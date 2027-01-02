import { Image } from 'expo-image';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { BrassSwitch, Chip, ClosetButton, Icons, LitBox } from '@/components/closet';
import { Field, ProgressLabel } from '@/components/FormKit';
import { Closet } from '@/constants/theme';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { goBackOr } from '@/lib/navigation';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import {
  formatSizeLabel,
  isShoesCategory,
  mergeCorrectedFields,
  normalizeStyleTags,
  parseGender,
  PRODUCT_GENDERS,
  PRODUCT_STYLE_OPTIONS,
  sizeOptionsForCategory,
  validateSize,
  type DetectedFieldValues,
  type ProductGender,
} from '@/features/brands/productAttributes';
import { FITS, fitLabel, hasFit, type GarmentFit } from '@/features/closet/fit';
import { confirmAsync } from '@/features/portal/dialog';
import { Column, Columns, Fields, Line, Notice, PortalCard, PortalPage, portalText, TextAction } from '@/features/portal/ui';
import {
  createProduct,
  deleteProduct,
  fetchBrand,
  fetchOwnedProducts,
  pickCatalogImageFromCamera,
  pickCatalogImageFromLibrary,
  setProductFeatured,
  updateProduct,
} from '@/features/catalog/api';
import { PhotoStatus } from '@/features/catalog/components/PhotoStatus';
import {
  ACCESSORY_TYPES,
  PRODUCT_CATEGORIES,
  type CatalogProduct,
} from '@/features/catalog/types';
import { saleDay, validateSaleInput } from '@/features/catalog/sale';

function pickPhoto(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return pickCatalogImageFromLibrary();
  }

  return new Promise((resolve, reject) => {
    Alert.alert('Add photo', 'Choose a source', [
      {
        text: 'Camera',
        onPress: () => {
          void pickCatalogImageFromCamera()
            .then(resolve)
            .catch(reject);
        },
      },
      {
        text: 'Gallery',
        onPress: () => {
          void pickCatalogImageFromLibrary()
            .then(resolve)
            .catch(reject);
        },
      },
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
    ]);
  });
}

export default function ProductFormScreen() {
  const router = useRouter();
  const { brandId, brandActive } = useAuth();
  const { productId } = useLocalSearchParams<{ productId?: string }>();
  const editing = Boolean(productId);
  const [brandName, setBrandName] = useState('');
  const [existing, setExisting] = useState<CatalogProduct | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [saleStartsAt, setSaleStartsAt] = useState('');
  const [saleEndsAt, setSaleEndsAt] = useState('');
  const [saleError, setSaleError] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [subcategory, setSubcategory] = useState('');
  const [primaryColor, setPrimaryColor] = useState('');
  const [pattern, setPattern] = useState('');
  const [initialDetected, setInitialDetected] = useState<DetectedFieldValues>({
    subcategory: null,
    primaryColor: null,
    pattern: null,
  });
  const [gender, setGender] = useState<ProductGender | null>(null);
  const [styleTags, setStyleTags] = useState<string[]>([]);
  const [sizes, setSizes] = useState<string[]>([]);
  const [fit, setFit] = useState<GarmentFit | null>(null);
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [featured, setFeatured] = useState(false);
  const [outOfStock, setOutOfStock] = useState(false);
  const [featuredBusy, setFeaturedBusy] = useState(false);
  const [featuredError, setFeaturedError] = useState<string | null>(null);

  useEffect(() => {
    if (!brandId) return;
    let active = true;
    void (async () => {
      try {
        const brand = await fetchBrand(brandId);
        if (!active) return;
        setBrandName(brand?.name ?? '');
        if (!productId || !brand) return;
        const products = await fetchOwnedProducts(brandId, brand.name);
        const product = products.find((item) => item.id === productId) ?? null;
        if (!active) return;
        setExisting(product);
        if (product) {
          setName(product.name);
          setDescription(product.description ?? '');
          setPrice(product.price == null ? '' : String(product.price));
          setSalePrice(product.salePrice == null ? '' : String(product.salePrice));
          setSaleStartsAt(saleDay(product.saleStartsAt));
          setSaleEndsAt(saleDay(product.saleEndsAt));
          setCategory(product.category);
          setSubcategory(product.subcategory ?? '');
          setPrimaryColor(product.primaryColor ?? '');
          setPattern(product.pattern ?? '');
          setInitialDetected({
            subcategory: product.subcategory ?? null,
            primaryColor: product.primaryColor ?? null,
            pattern: product.pattern ?? null,
          });
          setGender(parseGender(product.gender).value);
          setStyleTags(normalizeStyleTags(product.styleTags));
          setFit(product.fit);
          setSizes(
            product.sizes
              .map((size) => validateSize(size, product.category))
              .filter((size): size is string => Boolean(size)),
          );
          setFeatured(product.isFeatured);
          setOutOfStock(product.outOfStock);
        }
      } catch (err) {
        if (active) setError(authErrorMessage(err));
      }
    })();
    return () => {
      active = false;
    };
  }, [brandId, productId]);

  const parsedPrice = () => {
    const trimmed = price.trim();
    if (!trimmed) return null;
    const amount = Number(trimmed);
    if (!Number.isFinite(amount) || amount < 0) {
      throw new Error('Enter a price of zero or more, or leave it blank.');
    }
    return amount;
  };

  const displayPreview = imageUri || existing?.imageUrl;

  const save = async () => {
    if (!brandId) return;
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Enter a product name.');
      return;
    }
    if (!editing && !imageUri) {
      setError('Add a display photo.');
      return;
    }
    setBusy(true);
    setError(null);
    setSaleError(null);
    setProgress(0);
    try {
      const amount = parsedPrice();
      const saleCheck = validateSaleInput({
        regularPrice: amount,
        salePriceText: salePrice,
        saleStartsAtText: saleStartsAt,
        saleEndsAtText: saleEndsAt,
      });
      if (!saleCheck.ok) {
        setSaleError(saleCheck.error);
        setBusy(false);
        return;
      }
      const nextDetected: DetectedFieldValues = {
        subcategory: subcategory.trim() || null,
        primaryColor: primaryColor.trim() || null,
        pattern: pattern.trim() || null,
      };
      const nextCorrectedFields = mergeCorrectedFields(
        existing?.correctedFields,
        initialDetected,
        nextDetected,
      );
      const validSizes = sizes
        .map((size) => validateSize(size, category))
        .filter((size): size is string => Boolean(size));
      if (editing && existing) {
        await updateProduct({
          product: existing,
          name: trimmedName,
          description: description.trim() || null,
          price: amount,
          category,
          subcategory: nextDetected.subcategory,
          primaryColor: nextDetected.primaryColor,
          pattern: nextDetected.pattern,
          gender,
          styleTags: normalizeStyleTags(styleTags),
          sizes: validSizes,
          fit: hasFit(category) ? fit : null,
          correctedFields: nextCorrectedFields,
          isActive: existing.isActive,
          salePrice: saleCheck.salePrice,
          saleStartsAt: saleCheck.saleStartsAt,
          saleEndsAt: saleCheck.saleEndsAt,
          outOfStock,
          imageUri,
          onProgress: setProgress,
        });
      } else if (imageUri) {
        await createProduct({
          brandId,
          brandName,
          name: trimmedName,
          description: description.trim() || null,
          price: amount,
          category,
          subcategory: nextDetected.subcategory,
          primaryColor: nextDetected.primaryColor,
          pattern: nextDetected.pattern,
          gender,
          styleTags: normalizeStyleTags(styleTags),
          sizes: validSizes,
          fit: hasFit(category) ? fit : null,
          correctedFields: nextCorrectedFields,
          salePrice: saleCheck.salePrice,
          saleStartsAt: saleCheck.saleStartsAt,
          saleEndsAt: saleCheck.saleEndsAt,
          outOfStock,
          imageUri,
          onProgress: setProgress,
        });
      }
      goBackOr(router, '/brand/catalog');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const hide = async () => {
    if (!existing) return;
    setBusy(true);
    try {
      await updateProduct({
        product: existing,
        name: existing.name,
        description: existing.description,
        price: existing.price,
        category: existing.category,
        isActive: !existing.isActive,
      });
      goBackOr(router, '/brand/catalog');
    } catch (err) {
      setError(authErrorMessage(err));
      setBusy(false);
    }
  };

  const remove = () => {
    if (!existing) return;
    void confirmAsync('Delete product?', 'This removes the product and its photo.', 'Delete', true).then(
      (ok) => {
        if (!ok) return;
        setBusy(true);
        void deleteProduct(existing)
          .then(() => goBackOr(router, '/brand/catalog'))
          .catch((err) => {
            setError(authErrorMessage(err));
            setBusy(false);
          });
      },
    );
  };

  if (!brandActive) return <InactiveBrandNotice />;

  const choosePhoto = () =>
    void pickPhoto()
      .then((uri) => {
        if (uri) setImageUri(uri);
      })
      .catch((err) => setError(authErrorMessage(err)));
  const isDetected = (value: string | null, field: string) =>
    Boolean(value) && !existing?.correctedFields.includes(field);

  return (
    <PortalPage
      title={editing ? 'Edit product' : 'Add product'}
      back={{ label: 'My catalog', onPress: () => goBackOr(router, '/brand/catalog') }}
      actions={
        <>
          {existing ? (
            <>
              <ClosetButton label="Delete" kind="dangerInk" compact disabled={busy} onPress={remove} />
              <ClosetButton
                label={existing.isActive ? 'Hide' : 'Show'}
                kind="quiet"
                compact
                disabled={busy}
                onPress={() => void hide()}
              />
            </>
          ) : null}
          <ClosetButton
            label={editing ? 'Save product' : 'Add product'}
            kind="navy"
            compact
            busy={busy}
            onPress={() => void save()}
          />
        </>
      }>
      {existing?.hiddenByAdmin ? (
        <Notice
          title={`Hidden by Closette: ${existing.hiddenReason ?? 'Moderation review'}`}
          body="You can edit this product, but only Closette can show it again once it meets the guidelines."
        />
      ) : null}
      {busy ? <ProgressLabel value={progress} /> : null}
      {error ? <Text style={portalText.error}>{error}</Text> : null}

      <Columns>
        <Column flex={0.55}>
          <PortalCard>
            <Pressable accessibilityRole="button" accessibilityLabel="Choose the product photo" onPress={choosePhoto}>
              <LitBox rail style={styles.photoBox}>
                {displayPreview ? (
                  <Image source={{ uri: displayPreview }} style={styles.photo} contentFit="contain" />
                ) : (
                  <View style={[styles.photo, styles.noPhoto]}>
                    <SymbolView name={Icons.hanger} size={84} tintColor={Closet.linen} />
                    <Text style={portalText.strong}>Add the photo</Text>
                  </View>
                )}
              </LitBox>
            </Pressable>
            <View style={styles.photoLine}>
              {existing && !imageUri ? <PhotoStatus product={existing} /> : <View />}
              {displayPreview ? <TextAction label="Change photo" onPress={choosePhoto} /> : null}
            </View>
            <Text style={portalText.muted}>
              Show this product alone, front-on, on a plain background. Photos of a full outfit are rejected, because
              Muse and See it on me use them too. Closette checks every photo before the product goes on the app.
            </Text>
          </PortalCard>

          <PortalCard>
            <View style={styles.switchRow}>
              <View style={styles.switchWords}>
                <Text style={portalText.strong}>Feature in the app</Text>
                <Text style={portalText.muted}>
                  {editing ? 'Up to 4 featured products' : 'Save the product first'}
                </Text>
              </View>
              <BrassSwitch
                label="Feature in the Closette app"
                value={featured}
                disabled={!editing || featuredBusy}
                onValueChange={(next) => {
                  if (!existing) return;
                  setFeaturedBusy(true);
                  setFeaturedError(null);
                  void setProductFeatured(existing.id, next)
                    .then((product) => {
                      setFeatured(product.isFeatured);
                      setExisting(product);
                    })
                    .catch((err) => setFeaturedError(authErrorMessage(err)))
                    .finally(() => setFeaturedBusy(false));
                }}
              />
            </View>
            {featuredError ? <Text style={portalText.error}>{featuredError}</Text> : null}
            <View style={styles.switchRow}>
              <View style={styles.switchWords}>
                <Text style={portalText.strong}>Out of stock</Text>
                <Text style={portalText.muted}>Pauses orders and shows a badge. Saved with the product.</Text>
              </View>
              <BrassSwitch label="Mark as out of stock" value={outOfStock} onValueChange={setOutOfStock} />
            </View>
          </PortalCard>
        </Column>

        <Column>
          <PortalCard title="Details">
            <Field label="Name" value={name} onChangeText={setName} />
            <Field label="Description" value={description} onChangeText={setDescription} multiline />
            <Fields>
              <Field label="Price" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="84" />
              <Field
                label="Sale price (optional)"
                value={salePrice}
                onChangeText={(value) => {
                  setSalePrice(value);
                  setSaleError(null);
                }}
                placeholder="Below the price"
                keyboardType="decimal-pad"
              />
              <Field
                label="Sale starts"
                value={saleStartsAt}
                onChangeText={(value) => {
                  setSaleStartsAt(value);
                  setSaleError(null);
                }}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
              />
              <Field
                label="Sale ends"
                value={saleEndsAt}
                onChangeText={(value) => {
                  setSaleEndsAt(value);
                  setSaleError(null);
                }}
                placeholder="YYYY-MM-DD"
                autoCapitalize="none"
              />
            </Fields>
            {saleError ? <Text style={portalText.error}>{saleError}</Text> : null}
            {salePrice || saleStartsAt || saleEndsAt ? (
              <TextAction
                label="Remove sale"
                tone="danger"
                onPress={() => {
                  setSalePrice('');
                  setSaleStartsAt('');
                  setSaleEndsAt('');
                  setSaleError(null);
                }}
              />
            ) : null}
            <Choices label="Category">
              {PRODUCT_CATEGORIES.map((item) => (
                <Chip
                  key={item}
                  label={item}
                  onIvory
                  on={category === item}
                  onPress={() => {
                    const next = category === item ? null : item;
                    setCategory(next);
                    // "earrings" means nothing on a shirt, and the other way round.
                    if ((category === 'Accessories') !== (next === 'Accessories')) setSubcategory('');
                    setSizes((prev) =>
                      prev
                        .map((size) => validateSize(size, next))
                        .filter((size): size is string => Boolean(size)),
                    );
                  }}
                />
              ))}
            </Choices>
          </PortalCard>

          <PortalCard title="Read from the photo" meta="Change any value that looks off.">
            {category === 'Accessories' ? (
              <Choices label="Type" detected={isDetected(initialDetected.subcategory, 'subcategory')}>
                {ACCESSORY_TYPES.map((item) => {
                  const active = subcategory.trim().toLowerCase() === item.value;
                  return (
                    <Chip
                      key={item.value}
                      label={item.label}
                      onIvory
                      on={active}
                      onPress={() => setSubcategory(active ? '' : item.value)}
                    />
                  );
                })}
              </Choices>
            ) : null}
            <Fields>
              {[
                category === 'Accessories' ? null : (
                  <Field
                    key="type"
                    label={isDetected(initialDetected.subcategory, 'subcategory') ? 'Type, detected' : 'Type'}
                    accessibilityLabel="Product type"
                    value={subcategory}
                    onChangeText={setSubcategory}
                    placeholder="t-shirt, jeans, sneakers"
                    autoCapitalize="none"
                  />
                ),
                <Field
                  key="color"
                  label={isDetected(initialDetected.primaryColor, 'primary_color') ? 'Color, detected' : 'Color'}
                  accessibilityLabel="Primary color"
                  value={primaryColor}
                  onChangeText={setPrimaryColor}
                  placeholder="black, navy, beige"
                  autoCapitalize="none"
                />,
                <Field
                  key="pattern"
                  label={isDetected(initialDetected.pattern, 'pattern') ? 'Pattern, detected' : 'Pattern'}
                  accessibilityLabel="Pattern"
                  value={pattern}
                  onChangeText={setPattern}
                  placeholder="solid, striped, floral"
                  autoCapitalize="none"
                />,
              ].filter(Boolean)}
            </Fields>
          </PortalCard>

          <PortalCard title="Who it fits">
            <Choices label="Gender">
              {PRODUCT_GENDERS.map((item) => (
                <Chip
                  key={item}
                  label={item.charAt(0).toUpperCase() + item.slice(1)}
                  onIvory
                  on={gender === item}
                  onPress={() => setGender(gender === item ? null : item)}
                />
              ))}
            </Choices>
            <Choices label="Styles">
              {PRODUCT_STYLE_OPTIONS.map((option) => (
                <Chip
                  key={option.tag}
                  label={option.label}
                  onIvory
                  on={styleTags.includes(option.tag)}
                  onPress={() =>
                    setStyleTags((prev) =>
                      prev.includes(option.tag) ? prev.filter((tag) => tag !== option.tag) : [...prev, option.tag],
                    )
                  }
                />
              ))}
            </Choices>
            <Choices label={isShoesCategory(category) ? 'Sizes, EU 35 to 46' : 'Sizes, XS to XL'}>
              {sizeOptionsForCategory(category).map((size) => (
                <Chip
                  key={size}
                  label={formatSizeLabel(size, category)}
                  onIvory
                  on={sizes.includes(size)}
                  onPress={() =>
                    setSizes((prev) => (prev.includes(size) ? prev.filter((item) => item !== size) : [...prev, size]))
                  }
                />
              ))}
            </Choices>
            {hasFit(category) ? (
              <Choices label="Fit, regular if you leave it">
                {FITS.map((option) => (
                  <Chip
                    key={option}
                    label={fitLabel(option)}
                    onIvory
                    on={fit === option}
                    onPress={() => setFit(fit === option ? null : option)}
                  />
                ))}
              </Choices>
            ) : null}
          </PortalCard>
        </Column>
      </Columns>
    </PortalPage>
  );
}

function Choices({ label, detected = false, children }: { label: string; detected?: boolean; children: ReactNode }) {
  return (
    <View style={styles.choices}>
      <Text style={portalText.label}>{detected ? `${label}, detected` : label}</Text>
      <Line style={styles.chips}>{children}</Line>
    </View>
  );
}

const styles = StyleSheet.create({
  photoBox: { boxShadow: undefined },
  photo: { width: '100%', height: 300, marginTop: 44, marginBottom: 14 },
  noPhoto: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  photoLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  switchWords: { flex: 1 },
  choices: { gap: 9 },
  chips: { gap: 8 },
});
