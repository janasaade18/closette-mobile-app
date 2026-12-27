import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { ClosetButton, Icons } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import {
  FEATURED_LIMIT,
  fetchBrand,
  fetchOwnedProducts,
  setProductFeatured,
  setProductOutOfStock,
} from '@/features/catalog/api';
import { canFeatureMore } from '@/features/catalog/featured';
import { isOnSale, isSaleScheduled } from '@/features/catalog/sale';
import { PhotoStatus } from '@/features/catalog/components/PhotoStatus';
import { photoSummary } from '@/features/catalog/photoCheck';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { Grid, Line, Pill, PortalIcons, PortalPage, portalText, ProductTile, SearchBox, Segments, TextAction } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

type Filter = 'all' | 'active' | 'rejected' | 'waiting' | 'hidden' | 'out_of_stock';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'On the app' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'out_of_stock', label: 'Out of stock' },
];

/** Shoppers can see it right now. */
const isLive = (product: CatalogProduct) =>
  product.isActive && !product.hiddenByAdmin && product.photoStatus === 'approved';

export default function BrandCatalogScreen() {
  const router = useRouter();
  const { brandId, brandActive } = useAuth();
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [featureError, setFeatureError] = useState<string | null>(null);
  const [featuringId, setFeaturingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!brandId) return;
    try {
      setError(null);
      const brand = await fetchBrand(brandId);
      setProducts(brand ? await fetchOwnedProducts(brandId, brand.name) : []);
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

  useRealtimeRefresh({
    channel: `brand-catalog-${brandId ?? 'none'}`,
    tables: ['brand_products'],
    onChange: () => void load(),
    enabled: Boolean(brandId),
  });

  const featuredCount = products.filter((product) => product.isFeatured).length;

  const toggleFeatured = (product: CatalogProduct) => {
    if (!product.isFeatured && !canFeatureMore(featuredCount)) {
      setFeatureError('Unfeature one to feature this.');
      return;
    }
    if (!product.isFeatured && product.photoStatus !== 'approved') {
      setFeatureError('Only products with an approved photo can be featured.');
      return;
    }
    setFeatureError(null);
    setFeaturingId(product.id);
    void setProductFeatured(product.id, !product.isFeatured)
      .then((updated) => {
        setProducts((current) =>
          current.map((item) =>
            item.id === updated.id
              ? { ...item, isFeatured: updated.isFeatured, featuredAt: updated.featuredAt }
              : item,
          ),
        );
      })
      .catch((err) => setFeatureError(authErrorMessage(err)))
      .finally(() => setFeaturingId(null));
  };

  const toggleOutOfStock = (product: CatalogProduct) => {
    setFeatureError(null);
    setFeaturingId(product.id);
    void setProductOutOfStock(product.id, !product.outOfStock)
      .then((updated) => {
        setProducts((current) =>
          current.map((item) =>
            item.id === updated.id ? { ...item, outOfStock: updated.outOfStock } : item,
          ),
        );
      })
      .catch((err) => setFeatureError(authErrorMessage(err)))
      .finally(() => setFeaturingId(null));
  };

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return products.filter((product) => {
      if (filter === 'active' && !isLive(product)) return false;
      if (filter === 'rejected' && product.photoStatus !== 'rejected') return false;
      if (filter === 'waiting' && product.photoStatus !== 'pending' && product.photoStatus !== 'review') return false;
      if (filter === 'hidden' && product.isActive) return false;
      if (filter === 'out_of_stock' && !product.outOfStock) return false;
      if (!search) return true;
      return [product.name, product.category ?? ''].join(' ').toLowerCase().includes(search);
    });
  }, [filter, products, query]);

  if (!brandActive) return <InactiveBrandNotice />;

  const liveCount = products.filter(isLive).length;

  return (
    <PortalPage
      title="My catalog"
      subtitle={`${products.length} ${products.length === 1 ? 'product' : 'products'}, ${liveCount} on the app, ${featuredCount} of ${FEATURED_LIMIT} featured`}
      actions={
        <>
          <ClosetButton
            label="Import Excel"
            kind="quiet"
            compact
            icon={PortalIcons.upload}
            accessibilityLabel="Import Excel sheet"
            onPress={() => router.push('/brand/import')}
          />
          <ClosetButton
            label="Add product"
            kind="navy"
            compact
            icon={Icons.add}
            onPress={() => router.push('/brand/product/new')}
          />
        </>
      }>
      <Line>
        <SearchBox value={query} onChange={setQuery} placeholder="Search products" />
        <Segments options={FILTERS} value={filter} onChange={setFilter} />
      </Line>
      {products.length ? <Text style={portalText.muted}>Photos: {photoSummary(products)}</Text> : null}
      {featureError ? <Text style={portalText.error}>{featureError}</Text> : null}

      {loading ? <StatusBlock title="Loading catalog" /> : null}
      {!loading && error ? (
        <StatusBlock title="Could not load catalog" body={error} actionLabel="Try again" onAction={() => void load()} />
      ) : null}
      {!loading && !error && visible.length === 0 ? (
        products.length ? (
          <StatusBlock title="No matching products" body="Try another search or filter." />
        ) : (
          <StatusBlock title="No products yet" body="Add a product with a photo to start this catalog." />
        )
      ) : null}

      <Grid>
        {visible.map((product) => {
          const onSale = isOnSale(product) && product.salePrice != null;
          const open = () =>
            router.push({ pathname: '/brand/product/[productId]', params: { productId: product.id } });
          return (
            <ProductTile
              key={product.id}
              name={product.name}
              imageUrl={product.imageUrl}
              price={product.price != null ? formatPrice(onSale ? product.salePrice : product.price) : null}
              oldPrice={onSale ? formatPrice(product.price) : null}
              onOpen={open}>
              <Line style={styles.pills}>
                <Pill
                  label={isLive(product) ? 'On the app' : product.isActive ? 'Not on the app' : 'Hidden'}
                  tone={isLive(product) ? 'olive' : 'grey'}
                />
                {product.isFeatured ? <Pill label="Featured" tone="brass" /> : null}
                {onSale ? (
                  <Pill label="Sale" tone="rust" />
                ) : isSaleScheduled(product) ? (
                  <Pill label="Sale scheduled" tone="brass" />
                ) : null}
                {product.outOfStock ? <Pill label="Out of stock" tone="grey" /> : null}
              </Line>
              {isLive(product) ? null : <PhotoStatus product={product} compact />}
              {product.hiddenByAdmin ? (
                <Text style={portalText.error}>
                  Hidden by Closette: {product.hiddenReason ?? 'Moderation review'}
                </Text>
              ) : null}
              <View style={styles.actions}>
                <TextAction label="Edit" onPress={open} />
                <TextAction
                  label={product.isFeatured ? 'Unfeature' : 'Feature'}
                  tone="muted"
                  disabled={featuringId === product.id}
                  onPress={() => toggleFeatured(product)}
                />
                <TextAction
                  label={product.outOfStock ? 'Mark in stock' : 'Mark out of stock'}
                  tone="muted"
                  disabled={featuringId === product.id}
                  onPress={() => toggleOutOfStock(product)}
                />
              </View>
            </ProductTile>
          );
        })}
      </Grid>
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  pills: { gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10, marginTop: 'auto' },
});
