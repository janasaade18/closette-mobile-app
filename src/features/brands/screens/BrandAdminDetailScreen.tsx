import { useCallback, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { ClosetButton } from '@/components/closet';
import { Field, PasswordField, StatusBlock } from '@/components/FormKit';
import { goBackOr } from '@/lib/navigation';
import { authErrorMessage } from '@/features/auth/userProfile';
import { resetBrandPassword, setBrandActive } from '@/features/brands/adminApi';
import {
  deleteProduct,
  fetchBrand,
  fetchOwnedProducts,
  pickCatalogImage,
  setProductFeatured,
  updateBrandProfile,
} from '@/features/catalog/api';
import { formatPrice, type CatalogBrand, type CatalogProduct } from '@/features/catalog/types';
import { confirmAsync, notify } from '@/features/portal/dialog';
import { Column, Columns, DataTable, Line, PhotoCircle, Pill, PortalCard, PortalPage, portalText, TextAction, TwoLines, type TableColumn } from '@/features/portal/ui';

export default function BrandAdminDetailScreen() {
  const router = useRouter();
  const { brandId } = useLocalSearchParams<{ brandId: string }>();
  const [brand, setBrand] = useState<CatalogBrand | null>(null);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logoUri, setLogoUri] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!brandId) return;
    try {
      setError(null);
      const next = await fetchBrand(brandId);
      setBrand(next);
      setName(next?.name ?? '');
      setDescription(next?.description ?? '');
      setProducts(next ? await fetchOwnedProducts(next.id, next.name) : []);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [brandId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const save = async () => {
    if (!brand) return;
    if (!name.trim()) {
      setError('Enter a brand name.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await updateBrandProfile({
        brandId: brand.id,
        name: name.trim(),
        description: description.trim() || null,
        logoUri,
      });
      setBrand(next);
      setLogoUri(null);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleActive = () => {
    if (!brand) return;
    const next = !brand.isActive;
    void confirmAsync(
      next ? 'Activate brand?' : 'Deactivate brand?',
      next
        ? 'This brand and its visible products return to the shop.'
        : 'The brand stays in the database, but its products leave the shop and the owner is blocked.',
      next ? 'Activate' : 'Deactivate',
      !next,
    ).then((ok) => {
      if (!ok) return;
      setBusy(true);
      void setBrandActive(brand.id, next)
        .then(() => load())
        .catch((err) => setError(authErrorMessage(err)))
        .finally(() => setBusy(false));
    });
  };

  const resetPassword = async () => {
    if (!brand) return;
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await resetBrandPassword(brand.id, password);
      setPassword('');
      notify(
        'Password updated',
        `${result.ownerEmail ?? 'Brand login'} can sign in with the password you typed. They will be asked to choose a new one.`,
      );
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const unfeatureProduct = (product: CatalogProduct) => {
    void setProductFeatured(product.id, false)
      .then((updated) => {
        setProducts((current) =>
          current.map((item) =>
            item.id === updated.id
              ? { ...item, isFeatured: updated.isFeatured, featuredAt: updated.featuredAt }
              : item,
          ),
        );
      })
      .catch((err) => setError(authErrorMessage(err)));
  };

  const removeProduct = (product: CatalogProduct) => {
    void confirmAsync('Remove product?', `${product.name} will be deleted.`, 'Remove', true).then((ok) => {
      if (!ok) return;
      void deleteProduct(product)
        .then(() => load())
        .catch((err) => setError(authErrorMessage(err)));
    });
  };

  const columns: TableColumn<CatalogProduct>[] = [
    {
      key: 'product',
      title: 'Product',
      flex: 1.6,
      render: (product) => <TwoLines title={product.name} imageUrl={product.imageUrl} />,
    },
    {
      key: 'price',
      title: 'Price',
      width: 72,
      render: (product) => (product.price != null ? formatPrice(product.price) : 'None'),
    },
    {
      key: 'status',
      title: 'Status',
      width: 160,
      render: (product) => (
        <Line style={styles.pills}>
          <Pill label={product.isActive ? 'Visible' : 'Hidden'} tone={product.isActive ? 'olive' : 'grey'} />
          {product.isFeatured ? <Pill label="Featured" tone="brass" /> : null}
        </Line>
      ),
    },
    {
      key: 'actions',
      width: 144,
      render: (product) => (
        <Line>
          {product.isFeatured ? (
            <TextAction label="Unfeature" onPress={() => unfeatureProduct(product)} />
          ) : null}
          <TextAction label="Remove" tone="danger" onPress={() => removeProduct(product)} />
        </Line>
      ),
    },
  ];

  return (
    <PortalPage
      title={brand?.name ?? 'Brand'}
      subtitle={brand?.contactEmail ?? undefined}
      back={{ label: 'Brands', onPress: () => goBackOr(router, '/admin/brands') }}
      actions={
        brand ? (
          <>
            <Pill label={brand.isActive ? 'Active' : 'Inactive'} tone={brand.isActive ? 'olive' : 'grey'} />
            <ClosetButton
              label={brand.isActive ? 'Deactivate brand' : 'Activate brand'}
              kind={brand.isActive ? 'dangerInk' : 'navy'}
              compact
              busy={busy}
              onPress={toggleActive}
            />
          </>
        ) : null
      }>
      {loading ? <StatusBlock title="Loading brand" /> : null}
      {!loading && error && !brand ? (
        <StatusBlock title="Could not load brand" body={error} actionLabel="Try again" onAction={() => void load()} />
      ) : null}
      {!loading && !error && !brand ? <StatusBlock title="Brand not found" /> : null}
      {brand ? (
        <>
          {error ? <Text style={portalText.error}>{error}</Text> : null}
          <Columns>
            <Column flex={0.55}>
              <PortalCard title="Brand">
                <PhotoCircle
                  uri={logoUri || brand.logoUrl}
                  letter={brand.name}
                  label="Change the logo"
                  onPress={() => void pickCatalogImage().then((uri) => uri && setLogoUri(uri))}
                />
                <Field label="Name" value={name} onChangeText={setName} />
                <Field label="Description" value={description} onChangeText={setDescription} multiline />
                <Line>
                  <ClosetButton label="Save brand" kind="navy" compact busy={busy} onPress={() => void save()} />
                </Line>
              </PortalCard>
              <PortalCard title="Login" meta="The brand picks a new password the next time they sign in.">
                <PasswordField label="New temporary password" value={password} onChangeText={setPassword} />
                <Line>
                  <ClosetButton
                    label="Reset password"
                    kind="quiet"
                    compact
                    busy={busy}
                    onPress={() => void resetPassword()}
                  />
                </Line>
              </PortalCard>
            </Column>
            <Column>
              <PortalCard title="Products" right={<Text style={portalText.muted}>{products.length}</Text>}>
                {products.length === 0 ? (
                  <StatusBlock title="No products yet" />
                ) : (
                  <DataTable columns={columns} rows={products} keyOf={(product) => product.id} />
                )}
              </PortalCard>
            </Column>
          </Columns>
        </>
      ) : null}
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  pills: { gap: 6 },
});
