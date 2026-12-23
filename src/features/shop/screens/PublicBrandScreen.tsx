import { useCallback, useMemo, useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { goBackOr } from '@/lib/navigation';
import { FloatingCartButton } from '@/features/orders/components/FloatingCartButton';
import { StatusBlock } from '@/components/FormKit';
import {
  fetchPublicBrandCollections,
  type PublicBrandCollection,
} from '@/features/brands/collectionsApi';
import { fetchActiveBrandProducts, fetchBrand } from '@/features/catalog/api';
import { isOnSale } from '@/features/catalog/sale';
import { formatPrice, type CatalogBrand, type CatalogProduct } from '@/features/catalog/types';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import { SizeFitLabel } from '@/features/shop/components/SizeFitLabel';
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

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="button" onPress={() => goBackOr(router, '/shop')} style={styles.back}>
          <SymbolView
            name={{ ios: 'chevron.left', android: 'arrow_back', web: 'arrow_back' }}
            tintColor={Colors.light.primary}
            size={20}
          />
          <Text style={styles.backText}>Shop</Text>
        </Pressable>

        {loading ? <StatusBlock title="Loading products" /> : null}
        {!loading && error ? (
          <StatusBlock title="Could not load products" body={error} actionLabel="Try again" onAction={() => void load()} />
        ) : null}
        {!loading && !error && !brand ? <StatusBlock title="No products yet" /> : null}

        {brand ? (
          <View style={styles.heading}>
            {brand.coverUrl ? <Image source={{ uri: brand.coverUrl }} style={styles.cover} contentFit="cover" /> : null}
            {brand.logoUrl ? (
              <Image source={{ uri: brand.logoUrl }} style={styles.logo} contentFit="cover" />
            ) : null}
            <Text style={styles.title}>{brand.name}</Text>
            {brand.category ? <Text style={styles.meta}>{brand.category}</Text> : null}
            {brand.description ? <Text style={styles.description}>{brand.description}</Text> : null}
            {[brand.city, brand.country].filter(Boolean).length ? (
              <Text style={styles.meta}>{[brand.city, brand.country].filter(Boolean).join(', ')}</Text>
            ) : null}
            {brand.website ? <BrandLink url={brand.website} /> : null}
            {brand.instagram ? <BrandLink url={brand.instagram} /> : null}
            {brand.contactEmail ? <Text style={styles.meta}>{brand.contactEmail}</Text> : null}
            {brand.phone ? <Text style={styles.meta}>{brand.phone}</Text> : null}
          </View>
        ) : null}

        {!loading && brand && products.length === 0 ? <StatusBlock title="No products yet" /> : null}

        {sortedCollections.map((collection) => (
          <View key={collection.id} style={styles.collectionSection}>
            <Text style={styles.collectionTitle}>{collection.name}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.collectionRow}>
              {collection.products.map((product) => {
                const onSale = isOnSale(product);
                return (
                  <Pressable
                    key={product.id}
                    accessibilityRole="button"
                    accessibilityLabel={product.name}
                    onPress={() => setSelectedProduct(product)}
                    style={styles.collectionCard}>
                    <View style={styles.photoWrap}>
                      {product.imageUrl ? (
                        <Image
                          source={{ uri: product.imageUrl }}
                          style={styles.collectionPhoto}
                          contentFit="contain"
                          recyclingKey={product.id}
                        />
                      ) : (
                        <View style={styles.collectionPhoto} />
                      )}
                      {product.outOfStock ? (
                        <View style={styles.outOfStockBadge}>
                          <Text style={styles.saleBadgeText}>Out of stock</Text>
                        </View>
                      ) : onSale ? (
                        <View style={styles.saleBadge}>
                          <Text style={styles.saleBadgeText}>Sale</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text numberOfLines={2} style={styles.name}>
                      {product.name}
                    </Text>
                    {onSale ? (
                      <View style={styles.priceRow}>
                        <Text style={styles.salePrice}>{formatPrice(product.salePrice)}</Text>
                        <Text style={styles.strikePrice}>{formatPrice(product.price)}</Text>
                      </View>
                    ) : product.price != null ? (
                      <Text style={styles.price}>{formatPrice(product.price)}</Text>
                    ) : null}
                    <SizeFitLabel fit={sizeFit(product, profile)} />
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ))}

        {sortedProducts.length > 0 ? (
          <>
            {sortedCollections.length > 0 ? (
              <Text style={styles.collectionTitle}>All products</Text>
            ) : null}
            <View style={styles.grid}>
              {sortedProducts.map((product) => {
                const onSale = isOnSale(product);
                return (
                  <Pressable
                    key={product.id}
                    accessibilityRole="button"
                    accessibilityLabel={product.name}
                    onPress={() => setSelectedProduct(product)}
                    style={styles.card}>
                    <View style={styles.photoWrap}>
                      {product.imageUrl ? (
                        <Image
                          source={{ uri: product.imageUrl }}
                          style={styles.photo}
                          contentFit="contain"
                          recyclingKey={product.id}
                        />
                      ) : (
                        <View style={styles.photo} />
                      )}
                      {product.outOfStock ? (
                        <View style={styles.outOfStockBadge}>
                          <Text style={styles.saleBadgeText}>Out of stock</Text>
                        </View>
                      ) : onSale ? (
                        <View style={styles.saleBadge}>
                          <Text style={styles.saleBadgeText}>Sale</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text numberOfLines={2} style={styles.name}>
                      {product.name}
                    </Text>
                    {onSale ? (
                      <View style={styles.priceRow}>
                        <Text style={styles.salePrice}>{formatPrice(product.salePrice)}</Text>
                        <Text style={styles.strikePrice}>{formatPrice(product.price)}</Text>
                      </View>
                    ) : product.price != null ? (
                      <Text style={styles.price}>{formatPrice(product.price)}</Text>
                    ) : null}
                    <SizeFitLabel fit={sizeFit(product, profile)} />
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </ScrollView>

      <FeaturedProductSheet
        product={selectedProduct}
        buySource="brand_page"
        onClose={() => setSelectedProduct(null)}
      />
      <FloatingCartButton bottom={28} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 12, paddingBottom: 40 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4, marginBottom: 16 },
  backText: { fontFamily: Typeface.body, color: Colors.light.primary, fontSize: 15 },
  heading: { gap: 8, marginBottom: 18 },
  cover: { width: '100%', height: 140, borderRadius: 22, marginBottom: 8 },
  logo: { width: 72, height: 72, borderRadius: 36 },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  description: { fontFamily: Typeface.body, fontSize: 15, lineHeight: 22, color: Colors.light.textSecondary },
  meta: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  link: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  collectionSection: { marginBottom: 22 },
  collectionTitle: {
    fontFamily: Typeface.display,
    fontSize: 21,
    color: Colors.light.primary,
    marginBottom: 10,
  },
  collectionRow: { gap: 12, paddingRight: 4 },
  collectionCard: { width: 156, gap: 6 },
  collectionPhoto: {
    width: 156,
    height: 156,
    borderRadius: 22,
    backgroundColor: Colors.light.softBlue,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { width: '47%', gap: 6 },
  photo: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: 22,
    backgroundColor: Colors.light.softBlue,
  },
  name: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  price: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.primary },
  photoWrap: { position: 'relative' },
  saleBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#C87941',
  },
  saleBadgeText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: '#FFFFFF' },
  outOfStockBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#B42318',
  },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  salePrice: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#B42318' },
  strikePrice: {
    fontFamily: Typeface.body,
    fontSize: 12,
    color: Colors.light.textSecondary,
    textDecorationLine: 'line-through',
  },
});
