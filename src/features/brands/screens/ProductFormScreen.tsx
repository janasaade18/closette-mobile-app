import { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { goBackOr } from '@/lib/navigation';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { isBrandBuyUrl } from '@/features/brands/buyLink';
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
import { Field, PrimaryButton, ProgressLabel } from '@/components/FormKit';
import { confirmAsync, notify } from '@/features/portal/dialog';
import { PORTAL_FORM_MAX_WIDTH, usePortalLayout } from '@/features/portal/useLayout';
import {
  confidenceBandLabel,
  detectNecklaceMeasurements,
} from '@/features/brands/services/jewelryMeasure';
import {
  createProduct,
  deleteProduct,
  fetchBrand,
  fetchOwnedProducts,
  pickCatalogImageFromCamera,
  pickCatalogImageFromLibrary,
  setProductFeatured,
  updateProduct,
  brandImageUrl,
} from '@/features/catalog/api';
import { PhotoStatus } from '@/features/catalog/components/PhotoStatus';
import {
  PRODUCT_CATEGORIES,
  computeTryOnEnabled,
  isJewelryCategory,
  type CatalogProduct,
  type MeasureStatus,
} from '@/features/catalog/types';
import { validateSaleInput } from '@/features/catalog/sale';

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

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
  const { isWide } = usePortalLayout();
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
  const [affiliateUrl, setAffiliateUrl] = useState('');
  const [affiliateError, setAffiliateError] = useState<string | null>(null);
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
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [measureUri, setMeasureUri] = useState<string | null>(null);
  const [useDisplayForMeasure, setUseDisplayForMeasure] = useState(true);
  const [lengthMm, setLengthMm] = useState('');
  const [widthMm, setWidthMm] = useState('');
  const [pendantMm, setPendantMm] = useState('');
  const [measureConfidence, setMeasureConfidence] = useState<number | null>(
    null,
  );
  const [measureStatus, setMeasureStatus] = useState<MeasureStatus | null>(
    null,
  );
  const [measureNotes, setMeasureNotes] = useState<string | null>(null);
  const [measureModelVersion, setMeasureModelVersion] = useState<string | null>(
    null,
  );
  const [detecting, setDetecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [featured, setFeatured] = useState(false);
  const [outOfStock, setOutOfStock] = useState(false);
  const [featuredBusy, setFeaturedBusy] = useState(false);
  const [featuredError, setFeaturedError] = useState<string | null>(null);

  const jewelry = isJewelryCategory(category);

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
          setSaleStartsAt(toDateInput(product.saleStartsAt));
          setSaleEndsAt(toDateInput(product.saleEndsAt));
          setAffiliateUrl(product.affiliateUrl ?? '');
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
          setSizes(
            product.sizes
              .map((size) => validateSize(size, product.category))
              .filter((size): size is string => Boolean(size)),
          );
          setLengthMm(
            product.necklaceLengthMm == null
              ? ''
              : String(product.necklaceLengthMm),
          );
          setWidthMm(
            product.necklaceWidthMm == null
              ? ''
              : String(product.necklaceWidthMm),
          );
          setPendantMm(
            product.pendantDiameterMm == null
              ? ''
              : String(product.pendantDiameterMm),
          );
          setMeasureConfidence(product.measureConfidence);
          setMeasureStatus(product.measureStatus);
          setMeasureModelVersion(product.measureModelVersion);
          setUseDisplayForMeasure(!product.measureImagePath);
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

  const parseOptionalMm = (raw: string, label: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const value = Number(trimmed);
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error(`${label} must be a positive number in mm.`);
    }
    return value;
  };

  const displayPreview = imageUri || existing?.imageUrl;
  const measurePreview = useDisplayForMeasure
    ? displayPreview
    : measureUri ||
      (existing?.measureImagePath
        ? brandImageUrl(existing.measureImagePath, existing.updatedAt)
        : null);

  const jewelryPayload = () => {
    if (!jewelry) return undefined;
    const necklaceLengthMm = parseOptionalMm(lengthMm, 'Necklace length');
    const necklaceWidthMm = parseOptionalMm(widthMm, 'Necklace width');
    const pendantDiameterMm = parseOptionalMm(pendantMm, 'Pendant diameter');
    let status = measureStatus;
    // Manual entry / post-failure typing → accepted as manual (not auto-confirmed AI).
    if (
      (status === 'failed' || status == null) &&
      necklaceLengthMm != null &&
      necklaceWidthMm != null
    ) {
      status = 'manual';
    }
    return {
      jewelryKind: 'necklace' as const,
      subcategory: 'necklace',
      necklaceLengthMm,
      necklaceWidthMm,
      pendantDiameterMm,
      measureConfidence,
      measureStatus: status,
      measureModelVersion,
      measureImageUri: useDisplayForMeasure ? null : measureUri,
      clearMeasureImage: useDisplayForMeasure,
    };
  };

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
    if (jewelry && !useDisplayForMeasure && !measureUri && !existing?.measureImagePath) {
      setError('Add a measurement photo or choose Use Display Photo.');
      return;
    }
    if (jewelry && measureStatus === 'detected') {
      setError(
        'Confirm measurements before saving. AI estimates stay unconfirmed until you tap Confirm.',
      );
      return;
    }
    const trimmedLink = affiliateUrl.trim();
    if (trimmedLink && !isBrandBuyUrl(trimmedLink)) {
      setAffiliateError('Enter a link that starts with https://');
      return;
    }
    setBusy(true);
    setError(null);
    setAffiliateError(null);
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
      const jewelryFields = jewelryPayload();
      const nextLink = trimmedLink || null;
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
          correctedFields: nextCorrectedFields,
          isActive: existing.isActive,
          affiliateUrl: nextLink,
          salePrice: saleCheck.salePrice,
          saleStartsAt: saleCheck.saleStartsAt,
          saleEndsAt: saleCheck.saleEndsAt,
          outOfStock,
          imageUri,
          jewelry: jewelryFields,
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
          correctedFields: nextCorrectedFields,
          affiliateUrl: nextLink,
          salePrice: saleCheck.salePrice,
          saleStartsAt: saleCheck.saleStartsAt,
          saleEndsAt: saleCheck.saleEndsAt,
          outOfStock,
          imageUri,
          jewelry: jewelryFields,
          onProgress: setProgress,
        });
      }
      goBackOr(router, '/brand/catalog');
    } catch (err) {
      const message =
        err && typeof err === 'object' && 'message' in err && typeof err.message === 'string'
          ? err.message
          : '';
      if (message.includes('brand_products_affiliate_url_check')) {
        setAffiliateError('Enter a link that starts with https://');
      } else {
        setError(authErrorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const confirmMeasurements = () => {
    try {
      const length = parseOptionalMm(lengthMm, 'Necklace length');
      const width = parseOptionalMm(widthMm, 'Necklace width');
      if (length == null || width == null) {
        setError('Enter necklace length and width before confirming.');
        return;
      }
      setMeasureStatus(
        measureStatus === 'detected' || measureStatus === 'confirmed'
          ? 'confirmed'
          : 'manual',
      );
      setError(null);
    } catch (err) {
      setError(authErrorMessage(err));
    }
  };

  const runDetect = () => {
    const source = useDisplayForMeasure
      ? imageUri || existing?.imageUrl
      : measureUri ||
        (existing?.measureImagePath
          ? brandImageUrl(existing.measureImagePath, existing.updatedAt)
          : null) ||
        imageUri ||
        existing?.imageUrl;
    if (!source) {
      const msg = 'Add a display or measurement photo before detecting.';
      setError(msg);
      notify('Detect measurements', msg);
      return;
    }
    if (/^https?:\/\//i.test(source) && !imageUri && !measureUri) {
      const msg =
        'Re-select a local photo to run AI measurement (camera or gallery).';
      setError(msg);
      notify('Detect measurements', msg);
      return;
    }
    setDetecting(true);
    setError(null);
    setMeasureNotes('Detecting… keep Nest running on this Wi‑Fi.');
    void detectNecklaceMeasurements(source)
      .then((result) => {
        setMeasureNotes(result.notes);
        setMeasureModelVersion(result.model_version);
        setMeasureConfidence(result.confidence);
        if (result.status === 'failed') {
          setMeasureStatus('failed');
          const msg =
            result.notes || 'Detection failed. Enter measurements manually.';
          setError(msg);
          notify('Detection failed', msg);
          return;
        }
        setLengthMm(
          result.necklace_length_mm == null
            ? ''
            : String(result.necklace_length_mm),
        );
        setWidthMm(
          result.necklace_width_mm == null
            ? ''
            : String(result.necklace_width_mm),
        );
        setPendantMm(
          result.pendant_diameter_mm == null
            ? ''
            : String(result.pendant_diameter_mm),
        );
        setMeasureStatus('detected');
        setError(null);
      })
      .catch((err) => {
        const msg = authErrorMessage(err);
        setMeasureStatus('failed');
        setMeasureNotes(null);
        setError(msg);
        notify('Detect measurements', msg);
      })
      .finally(() => setDetecting(false));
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

  const tryOnPreview = computeTryOnEnabled({
    jewelryKind: jewelry ? 'necklace' : null,
    necklaceLengthMm: Number(lengthMm) || null,
    necklaceWidthMm: Number(widthMm) || null,
    measureStatus,
  });

  if (!brandActive) return <InactiveBrandNotice />;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[styles.content, isWide ? styles.wideForm : styles.narrowForm]}
        keyboardShouldPersistTaps="handled">
        <Pressable accessibilityRole="button" onPress={() => goBackOr(router, '/brand/catalog')} style={styles.back}>
          <SymbolView
            name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
            tintColor={Colors.light.primary}
            size={20}
          />
          <Text style={styles.backText}>My catalog</Text>
        </Pressable>
        <Text style={styles.title}>{editing ? 'Edit product' : 'Add product'}</Text>

        {existing?.hiddenByAdmin ? (
          <View style={styles.hiddenNotice}>
            <Text style={styles.hiddenNoticeTitle}>
              Hidden by Closette: {existing.hiddenReason ?? 'Moderation review'}
            </Text>
            <Text style={styles.hiddenNoticeBody}>
              You can edit this product, but only Closette can unhide it once it meets guidelines.
            </Text>
          </View>
        ) : null}

        <Text style={styles.sectionLabel}>Display Photo</Text>
        {existing && !imageUri ? <PhotoStatus product={existing} /> : null}
        <Text style={styles.helper}>
          Closette checks every photo before the product goes on the app.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() =>
            void pickPhoto()
              .then((uri) => {
                if (uri) setImageUri(uri);
              })
              .catch((err) => setError(authErrorMessage(err)))
          }
          style={styles.photoButton}>
          {displayPreview ? (
            <Image source={{ uri: displayPreview }} style={styles.photo} />
          ) : (
            <Text style={styles.photoText}>Add display photo</Text>
          )}
        </Pressable>
        <Text style={styles.photoTip}>
          Show this product alone, front-on, on a plain background. Photos of a full outfit are rejected, because Muse
          and See it on me use them too.
        </Text>

        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="Description" value={description} onChangeText={setDescription} multiline />
        <Field label="Price" value={price} onChangeText={setPrice} keyboardType="decimal-pad" />

        <View style={styles.saleBox}>
          <View style={styles.saleHeader}>
            <Text style={styles.sectionLabel}>Timed sale (optional)</Text>
            {salePrice || saleStartsAt || saleEndsAt ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setSalePrice('');
                  setSaleStartsAt('');
                  setSaleEndsAt('');
                  setSaleError(null);
                }}
                style={styles.removeSaleButton}>
                <Text style={styles.removeSaleText}>Remove sale</Text>
              </Pressable>
            ) : null}
          </View>
          <Field
            label="Sale price"
            value={salePrice}
            onChangeText={(value) => {
              setSalePrice(value);
              setSaleError(null);
            }}
            placeholder="Must be below regular price"
            keyboardType="decimal-pad"
          />
          <Field
            label="Sale start date"
            value={saleStartsAt}
            onChangeText={(value) => {
              setSaleStartsAt(value);
              setSaleError(null);
            }}
            placeholder="YYYY-MM-DD"
            autoCapitalize="none"
          />
          <Field
            label="Sale end date"
            value={saleEndsAt}
            onChangeText={(value) => {
              setSaleEndsAt(value);
              setSaleError(null);
            }}
            placeholder="YYYY-MM-DD"
            autoCapitalize="none"
          />
          {saleError ? <Text style={styles.error}>{saleError}</Text> : null}
        </View>
        <Field
          label="Product link"
          value={affiliateUrl}
          onChangeText={(value) => {
            setAffiliateUrl(value);
            setAffiliateError(null);
          }}
          placeholder="https://yourbrand.com/product"
          keyboardType="url"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Text style={styles.helper}>Buy in the Closette app opens this page.</Text>
        {affiliateError ? <Text style={styles.error}>{affiliateError}</Text> : null}
        <View style={styles.categories}>
          {PRODUCT_CATEGORIES.map((item) => (
            <Pressable
              key={item}
              onPress={() => {
                const next = category === item ? null : item;
                setCategory(next);
                setSizes((prev) =>
                  prev
                    .map((size) => validateSize(size, next))
                    .filter((size): size is string => Boolean(size)),
                );
                if (!isJewelryCategory(next)) {
                  setMeasureStatus(null);
                  setMeasureConfidence(null);
                  setMeasureNotes(null);
                  setMeasureModelVersion(null);
                  setLengthMm('');
                  setWidthMm('');
                  setPendantMm('');
                  setMeasureUri(null);
                  setUseDisplayForMeasure(true);
                }
              }}
              style={[styles.chip, category === item && styles.chipOn]}>
              <Text style={[styles.chipText, category === item && styles.chipTextOn]}>{item}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.saleBox}>
          <Text style={styles.sectionLabel}>Detected attributes</Text>
          <Text style={styles.helper}>
            Auto-detected from the product photo. Change any value if it looks off.
          </Text>
          <View style={styles.detectedField}>
            <View style={styles.detectedHeader}>
              <Text style={styles.fieldLabel}>Type</Text>
              {initialDetected.subcategory &&
              !existing?.correctedFields.includes('subcategory') ? (
                <View style={styles.detectedBadge}>
                  <Text style={styles.detectedBadgeText}>Detected</Text>
                </View>
              ) : null}
            </View>
            <TextInput
              accessibilityLabel="Product type"
              value={subcategory}
              onChangeText={setSubcategory}
              placeholder="e.g. t-shirt, jeans, sneakers"
              placeholderTextColor={Colors.light.textSecondary}
              autoCapitalize="none"
              style={styles.input}
            />
          </View>
          <View style={styles.detectedField}>
            <View style={styles.detectedHeader}>
              <Text style={styles.fieldLabel}>Color</Text>
              {initialDetected.primaryColor &&
              !existing?.correctedFields.includes('primary_color') ? (
                <View style={styles.detectedBadge}>
                  <Text style={styles.detectedBadgeText}>Detected</Text>
                </View>
              ) : null}
            </View>
            <TextInput
              accessibilityLabel="Primary color"
              value={primaryColor}
              onChangeText={setPrimaryColor}
              placeholder="e.g. black, navy, beige"
              placeholderTextColor={Colors.light.textSecondary}
              autoCapitalize="none"
              style={styles.input}
            />
          </View>
          <View style={styles.detectedField}>
            <View style={styles.detectedHeader}>
              <Text style={styles.fieldLabel}>Pattern</Text>
              {initialDetected.pattern &&
              !existing?.correctedFields.includes('pattern') ? (
                <View style={styles.detectedBadge}>
                  <Text style={styles.detectedBadgeText}>Detected</Text>
                </View>
              ) : null}
            </View>
            <TextInput
              accessibilityLabel="Pattern"
              value={pattern}
              onChangeText={setPattern}
              placeholder="e.g. solid, striped, floral"
              placeholderTextColor={Colors.light.textSecondary}
              autoCapitalize="none"
              style={styles.input}
            />
          </View>
        </View>

        <Text style={styles.sectionLabel}>Gender</Text>
        <View style={styles.categories}>
          {PRODUCT_GENDERS.map((item) => {
            const label = item.charAt(0).toUpperCase() + item.slice(1);
            const active = gender === item;
            return (
              <Pressable
                key={item}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setGender(active ? null : item)}
                style={[styles.chip, active && styles.chipOn]}>
                <Text style={[styles.chipText, active && styles.chipTextOn]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>Styles</Text>
        <View style={styles.categories}>
          {PRODUCT_STYLE_OPTIONS.map((option) => {
            const active = styleTags.includes(option.tag);
            return (
              <Pressable
                key={option.tag}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() =>
                  setStyleTags((prev) =>
                    prev.includes(option.tag)
                      ? prev.filter((tag) => tag !== option.tag)
                      : [...prev, option.tag],
                  )
                }
                style={[styles.chip, active && styles.chipOn]}>
                <Text style={[styles.chipText, active && styles.chipTextOn]}>
                  {option.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionLabel}>
          {isShoesCategory(category) ? 'Sizes (EU 35–46)' : 'Sizes (XS–XL)'}
        </Text>
        <View style={styles.categories}>
          {sizeOptionsForCategory(category).map((size) => {
            const active = sizes.includes(size);
            return (
              <Pressable
                key={size}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() =>
                  setSizes((prev) =>
                    prev.includes(size)
                      ? prev.filter((item) => item !== size)
                      : [...prev, size],
                  )
                }
                style={[styles.chip, active && styles.chipOn]}>
                <Text style={[styles.chipText, active && styles.chipTextOn]}>
                  {formatSizeLabel(size, category)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.featuredRow}>
          <View style={styles.featuredCopy}>
            <Text style={styles.sectionLabel}>Featured</Text>
            <Text style={styles.featuredLabel}>Feature in the Closette app</Text>
            <Text style={styles.helper}>Up to 4 featured products.</Text>
            {!editing ? <Text style={styles.helper}>Save the product first.</Text> : null}
            {featuredError ? <Text style={styles.error}>{featuredError}</Text> : null}
          </View>
          <Switch
            accessibilityLabel="Feature in the Closette app"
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
            trackColor={{ false: Colors.light.border, true: Colors.light.primary }}
            thumbColor={Colors.light.onPrimary}
          />
        </View>

        <View style={styles.featuredRow}>
          <View style={styles.featuredCopy}>
            <Text style={styles.sectionLabel}>Inventory</Text>
            <Text style={styles.featuredLabel}>Mark as out of stock</Text>
            <Text style={styles.helper}>
              Shows an Out of stock badge to shoppers everywhere and pauses orders.
            </Text>
          </View>
          <Switch
            accessibilityLabel="Mark as out of stock"
            value={outOfStock}
            onValueChange={setOutOfStock}
            trackColor={{ false: Colors.light.border, true: '#B42318' }}
            thumbColor={Colors.light.onPrimary}
          />
        </View>

        {jewelry ? (
          <View style={styles.jewelryBlock}>
            <Text style={styles.sectionLabel}>Measurement Photo</Text>
            <Text style={styles.helper}>
              Upload a clear photo of the jewelry for AI measurement, or use the
              display photo. No ruler required — estimates only.
            </Text>
            <Pressable
              onPress={() => setUseDisplayForMeasure((value) => !value)}
              style={[styles.toggle, useDisplayForMeasure && styles.toggleOn]}>
              <Text
                style={[
                  styles.toggleText,
                  useDisplayForMeasure && styles.toggleTextOn,
                ]}>
                {useDisplayForMeasure
                  ? 'Using display photo for AI'
                  : 'Use display photo for AI'}
              </Text>
            </Pressable>
            {!useDisplayForMeasure ? (
              <Pressable
                onPress={() =>
                  void pickPhoto()
                    .then((uri) => {
                      if (uri) setMeasureUri(uri);
                    })
                    .catch((err) => setError(authErrorMessage(err)))
                }
                style={styles.photoButton}>
                {measurePreview ? (
                  <Image source={{ uri: measurePreview }} style={styles.photo} />
                ) : (
                  <Text style={styles.photoText}>Add measurement photo</Text>
                )}
              </Pressable>
            ) : null}

            <PrimaryButton
              label={detecting ? 'Detecting…' : 'Detect Measurements'}
              onPress={runDetect}
              busy={detecting || busy}
            />

            {error && jewelry ? (
              <Text style={styles.error}>{error}</Text>
            ) : null}
            {measureNotes ? (
              <Text style={styles.notes}>{measureNotes}</Text>
            ) : null}
            <Text style={styles.helper}>
              {detecting
                ? 'Calling Nest /jewelry/measure…'
                : confidenceBandLabel(measureConfidence)}
              {measureStatus ? ` · Status: ${measureStatus}` : ''}
              {measureModelVersion ? ` · ${measureModelVersion}` : ''}
            </Text>

            <Text style={styles.fieldLabel}>Necklace length (mm)</Text>
            <TextInput
              value={lengthMm}
              onChangeText={(value) => {
                setLengthMm(value);
                // Edits keep brand values in the fields; status stays detected
                // until Confirm (or becomes manual after failed/empty AI).
                if (measureStatus === 'confirmed') setMeasureStatus('detected');
              }}
              keyboardType="decimal-pad"
              placeholder="e.g. 450"
              placeholderTextColor={Colors.light.textSecondary}
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>Necklace width / chain thickness (mm)</Text>
            <TextInput
              value={widthMm}
              onChangeText={(value) => {
                setWidthMm(value);
                if (measureStatus === 'confirmed') setMeasureStatus('detected');
              }}
              keyboardType="decimal-pad"
              placeholder="e.g. 2.5"
              placeholderTextColor={Colors.light.textSecondary}
              style={styles.input}
            />
            <Text style={styles.fieldLabel}>Pendant diameter (mm, optional)</Text>
            <TextInput
              value={pendantMm}
              onChangeText={(value) => {
                setPendantMm(value);
                if (measureStatus === 'confirmed') setMeasureStatus('detected');
              }}
              keyboardType="decimal-pad"
              placeholder="e.g. 12"
              placeholderTextColor={Colors.light.textSecondary}
              style={styles.input}
            />

            <Pressable onPress={confirmMeasurements} style={styles.confirmBtn}>
              <Text style={styles.confirmText}>
                Confirm measurements for save
              </Text>
            </Pressable>
            <Text style={styles.helper}>
              AI values stay unconfirmed until you confirm. Try-on eligibility:{' '}
              {tryOnPreview ? 'eligible after save' : 'not yet (need confirmed length + width)'}
            </Text>
          </View>
        ) : null}

        {busy ? <ProgressLabel value={progress} /> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton label={editing ? 'Save product' : 'Add product'} onPress={() => void save()} busy={busy} />
        {existing ? (
          <View style={styles.row}>
            <Pressable onPress={() => void hide()} style={styles.secondary}>
              <Text style={styles.secondaryText}>{existing.isActive ? 'Hide' : 'Show'}</Text>
            </Pressable>
            <Pressable onPress={remove} style={styles.secondary}>
              <Text style={styles.danger}>Delete</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 12, paddingBottom: 48, gap: 14 },
  wideForm: { width: '100%', maxWidth: PORTAL_FORM_MAX_WIDTH, alignSelf: 'center' },
  narrowForm: { paddingBottom: 56 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backText: { fontFamily: Typeface.body, color: Colors.light.primary, fontSize: 15 },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  sectionLabel: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    color: Colors.light.primary,
  },
  helper: {
    fontFamily: Typeface.body,
    fontSize: 12,
    color: Colors.light.textSecondary,
    marginTop: -6,
  },
  photoTip: {
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.textSecondary,
  },
  notes: {
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.primary,
  },
  photoButton: {
    height: 180,
    borderRadius: 24,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  photo: { width: '100%', height: '100%' },
  photoText: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  featuredRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
  },
  featuredCopy: { flex: 1, minWidth: 0, gap: 4 },
  featuredLabel: { fontFamily: Typeface.body, fontSize: 15, color: Colors.light.primary },
  chip: {
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.light.outlineBlue,
    backgroundColor: Colors.light.backgroundElement,
  },
  chipOn: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.body, color: Colors.light.primary, fontSize: 13 },
  chipTextOn: { color: Colors.light.onPrimary },
  jewelryBlock: { gap: 12 },
  toggle: {
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
    paddingHorizontal: 14,
  },
  toggleOn: { backgroundColor: Colors.light.primary },
  toggleText: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  toggleTextOn: { color: Colors.light.onPrimary },
  fieldLabel: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 12,
    color: Colors.light.textSecondary,
  },
  input: {
    minHeight: 48,
    borderWidth: 2,
    borderColor: Colors.light.outlineBlue,
    borderRadius: 16,
    paddingHorizontal: 14,
    fontFamily: Typeface.body,
    fontSize: 15,
    color: Colors.light.primary,
    backgroundColor: Colors.light.backgroundElement,
  },
  confirmBtn: {
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  confirmText: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  error: { color: Colors.light.rust, fontFamily: Typeface.body, fontSize: 14 },
  row: { flexDirection: 'row', gap: 10 },
  secondary: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  secondaryText: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  danger: { fontFamily: Typeface.bodyStrong, color: Colors.light.rust },
  hiddenNotice: {
    borderRadius: 18,
    padding: 14,
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#F3C6C6',
    gap: 4,
  },
  hiddenNoticeTitle: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    color: '#B42318',
  },
  hiddenNoticeBody: {
    fontFamily: Typeface.body,
    fontSize: 13,
    lineHeight: 19,
    color: '#7A271A',
  },
  saleBox: {
    borderRadius: 18,
    padding: 14,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 10,
  },
  saleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  removeSaleButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F3C6C6',
    backgroundColor: '#FFF5F5',
  },
  removeSaleText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 12,
    color: '#B42318',
  },
  detectedField: {
    gap: 6,
  },
  detectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  detectedBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: Colors.light.softBlue,
  },
  detectedBadgeText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 11,
    color: Colors.light.primary,
  },
});
