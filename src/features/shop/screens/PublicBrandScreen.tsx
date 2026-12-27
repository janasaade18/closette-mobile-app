import { useCallback, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';

import { ClosetButton, EmptyHangers, HookLoader, SectionTitle, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { goBackOr } from '@/lib/navigation';
import { CartButton } from '@/features/orders/components/CartButton';
import {
  fetchPublicBrandCollections,
  type PublicBrandCollection,
} from '@/features/brands/collectionsApi';
import { fetchActiveBrandProducts, fetchBrand } from '@/features/catalog/api';
import type { CatalogBrand, CatalogProduct } from '@/features/catalog/types';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { FeaturedProductCard } from '@/features/shop/components/FeaturedProductCard';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import { sizeFit, sortBySizeFit } from '@/features/shop/sizeFit';

function BrandLink({ url }: { url: string }) {
  return (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(url)}>
      <Text style={styles.link}>{url}</Text>
    </Pressable>
  );
}

export default function PublicBrandScreen() {
  const router = useRouter();
  const { brandId: ownedBrandId, profile } = useAuth();
  const params = useLocalSearchParams<{ brandId: string }>();
  const brandId = params.brandId || ownedBrandId;
  const [brand, setBrand] = useState<CatalogBrand | null>(null);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [collections, setCollections] = useState<PublicBrandCollection[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<CatalogProduct | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const sortedProducts = useMemo(
    () => sortBySizeFit(products, (product) => sizeFit(product, profile)),
    [products, profile],
  );

  const sortedCollections = useMemo(
    () =>
      collections.map((collection) => ({
        ...collection,
        products: sortBySizeFit(collection.products, (product) => sizeFit(product, profile)),
      })),
    [collections, profile],
  );

  const load = useCallback(async () => {
    if (!brandId) return;
    try {
      setError(null);
      const nextBrand = await fetchBrand(brandId);
      const visible = nextBrand && (nextBrand.isActive || nextBrand.id === ownedBrandId) ? nextBrand : null;
      setBrand(visible);
      if (visible) {
        const activeProducts = await fetchActiveBrandProducts(visible.id);
        setProducts(activeProducts);
        try {
          setCollections(await fetchPublicBrandCollections(visible.id, activeProducts));
        } catch {
          setCollections([]);
        }
      } else {
        setProducts([]);
        setCollections([]);
      }
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [brandId, ownedBrandId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: `public-brand-${brandId ?? 'none'}`,
    tables: ['brand_products', 'brand_collections', 'brand_collection_products', 'brands'],
    onChange: () => void load(),
    enabled: Boolean(brandId),
  });

  const place = brand ? [brand.city, brand.country].filter(Boolean).join(', ') : '';

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <TopBar
        title={brand?.name ?? ''}
        onBack={() => goBackOr(router, '/shop')}
        right={<CartButton hideWhenEmpty />}
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? <HookLoader body="Loading products…" style={styles.wait} /> : null}
        {!loading && error ? (
          <Message title="Could not load products" body={error} onRetry={() => void load()} />
        ) : null}
        {!loading && !error && !brand ? <Message title="No products yet" /> : null}

        {brand ? (
          <View style={styles.card}>
            {brand.coverUrl ? (
              <Image source={{ uri: brand.coverUrl }} style={styles.cover} contentFit="cover" />
            ) : null}
            <View style={styles.cardRow}>
              <View style={styles.logo}>
                {brand.logoUrl ? (
                  <Image source={{ uri: brand.logoUrl }} style={styles.logoImage} contentFit="cover" />
                ) : (
                  <Text style={styles.mark}>{brand.name.trim().slice(0, 1).toUpperCase()}</Text>
                )}
              </View>
              <View style={styles.cardWords}>
                {brand.description ? <Text style={styles.description}>{brand.description}</Text> : null}
                <Text style={styles.meta}>
                  {[
                    products.length ? `${products.length} ${products.length === 1 ? 'product' : 'products'}` : null,
                    brand.category,
                    place || null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </Text>
              </View>
            </View>
            {brand.website || brand.instagram || brand.contactEmail || brand.phone ? (
              <View style={styles.contact}>
                {brand.website ? <BrandLink url={brand.website} /> : null}
                {brand.instagram ? <BrandLink url={brand.instagram} /> : null}
                {brand.contactEmail ? <Text style={styles.meta}>{brand.contactEmail}</Text> : null}
                {brand.phone ? <Text style={styles.meta}>{brand.phone}</Text> : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {!loading && brand && products.length === 0 ? <Message title="No products yet" /> : null}

        {sortedCollections.map((collection) => (
          <View key={collection.id} style={styles.group}>
            <SectionTitle title={collection.name} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.bleed}
              contentContainerStyle={styles.row}>
              {collection.products.map((product) => (
                <FeaturedProductCard
                  key={product.id}
                  product={product}
                  onPress={() => setSelectedProduct(product)}
                />
              ))}
            </ScrollView>
          </View>
        ))}

        {sortedProducts.length > 0 ? (
          <View style={styles.group}>
            {sortedCollections.length > 0 ? <SectionTitle title="All products" /> : null}
            <View style={styles.grid}>
              {sortedProducts.map((product) => (
                <FeaturedProductCard
                  key={product.id}
                  product={product}
                  onPress={() => setSelectedProduct(product)}
                  style={styles.gridItem}
                />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      <FeaturedProductSheet
        product={selectedProduct}
        source="brand_page"
        onClose={() => setSelectedProduct(null)}
      />
    </SafeAreaView>
  );
}

function Message({ title, body, onRetry }: { title: string; body?: string; onRetry?: () => void }) {
  return (
    <View style={styles.message}>
      <EmptyHangers count={3} onNavy />
      <Text style={styles.messageTitle}>{title}</Text>
      {body ? <Text style={styles.messageBody}>{body}</Text> : null}
      {onRetry ? <ClosetButton label="Try again" compact onPress={onRetry} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 8, paddingBottom: 48, gap: 24 },
  wait: { height: 260 },
  card: { gap: 16, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: Closet.edge, ...Surface.drawer },
  cover: { width: '100%', height: 130, borderRadius: 12 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  logo: {
    width: 76,
    height: 76,
    borderRadius: 38,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Closet.brass,
    backgroundColor: Closet.lining,
  },
  logoImage: { width: '100%', height: '100%' },
  mark: { ...Type.display, color: Closet.ink },
  cardWords: { flex: 1, gap: 4 },
  description: { ...Type.body, color: Closet.ivory },
  meta: { ...Type.small, color: Closet.muted },
  contact: { gap: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: Closet.edge },
  link: { ...Type.smallBold, color: Closet.brass },
  group: { gap: 14 },
  bleed: { marginHorizontal: -PageGutter },
  row: { gap: 14, paddingHorizontal: PageGutter },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 20 },
  gridItem: { width: '47.8%' },
  message: { alignItems: 'center', gap: 12, paddingVertical: 12 },
  messageTitle: { ...Type.heading, color: Closet.ivory, marginTop: 12 },
  messageBody: { ...Type.body, color: Closet.muted, textAlign: 'center' },
});
