import { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import { StatusBlock } from '@/components/FormKit';
import { FEATURED_LIMIT, fetchBrand, fetchOwnedProducts, setProductFeatured } from '@/features/catalog/api';
import { isBrandBuyUrl } from '@/features/brands/buyLink';
import { canFeatureMore } from '@/features/catalog/featured';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { usePortalLayout } from '@/features/portal/useLayout';

type Filter = 'all' | 'active' | 'hidden';

export default function BrandCatalogScreen() {
  const router = useRouter();
  const { brandId, brandActive } = useAuth();
  const { isWide } = usePortalLayout();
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

  const featuredCount = products.filter((product) => product.isFeatured).length;

  const toggleFeatured = (product: CatalogProduct) => {
    if (!product.isFeatured && !canFeatureMore(featuredCount)) {
      setFeatureError('Unfeature one to feature this.');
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

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return products.filter((product) => {
      if (filter === 'active' && !product.isActive) return false;
      if (filter === 'hidden' && product.isActive) return false;
      if (!search) return true;
      return [product.name, product.category ?? ''].join(' ').toLowerCase().includes(search);
    });
  }, [filter, products, query]);

  if (!brandActive) return <InactiveBrandNotice />;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>My catalog</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add product"
            onPress={() => router.push('/brand/product/new')}
            style={styles.icon}>
            <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} tintColor={Colors.light.primary} size={22} />
          </Pressable>
        </View>
        <Text style={styles.featuredCount}>
          Featured: {featuredCount} of {FEATURED_LIMIT}
        </Text>
        {featureError ? <Text style={styles.featureError}>{featureError}</Text> : null}
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search products"
          placeholderTextColor={Colors.light.textSecondary}
          style={styles.search}
        />
        <View style={styles.filters}>
          {(['all', 'active', 'hidden'] as const).map((item) => (
            <Pressable key={item} onPress={() => setFilter(item)} style={[styles.chip, filter === item && styles.chipOn]}>
              <Text style={[styles.chipText, filter === item && styles.chipTextOn]}>
                {item[0].toUpperCase() + item.slice(1)}
              </Text>
            </Pressable>
          ))}
        </View>
        {loading ? <StatusBlock title="Loading catalog" /> : null}
        {!loading && error ? (
          <StatusBlock title="Could not load catalog" body={error} actionLabel="Try again" onAction={() => void load()} />
        ) : null}
        {!loading && !error && visible.length === 0 ? (
          <StatusBlock title="No products yet" body="Add a product with a photo to start this catalog." />
        ) : null}
        <View style={isWide ? styles.grid : undefined}>
          {visible.map((product) => (
            <View key={product.id} style={isWide ? styles.gridCard : styles.card}>
              {isWide ? (
                <>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={product.name}
                    onPress={() =>
                      router.push({ pathname: '/brand/product/[productId]', params: { productId: product.id } })
                    }
                    style={styles.gridOpen}>
                    {product.imageUrl ? (
                      <Image source={{ uri: product.imageUrl }} style={styles.gridPhoto} />
                    ) : (
                      <View style={styles.gridPhoto} />
                    )}
                    <View style={styles.copy}>
                      <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={1}>
                          {product.name}
                        </Text>
                        {product.isFeatured ? (
                          <View style={styles.badge}>
                            <Text style={styles.badgeText}>Featured</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.meta} numberOfLines={1}>
                        {product.isActive ? 'Visible' : 'Hidden'}
                        {product.price != null ? ` · ${formatPrice(product.price)}` : ''}
                      </Text>
                      {!isBrandBuyUrl(product.affiliateUrl) ? (
                        <Text style={styles.noBuyLink}>No buy link</Text>
                      ) : null}
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={product.isFeatured ? `Unfeature ${product.name}` : `Feature ${product.name}`}
                    disabled={featuringId === product.id}
                    onPress={() => toggleFeatured(product)}
                    style={styles.featureButton}>
                    <Text style={styles.featureButtonText}>{product.isFeatured ? 'Unfeature' : 'Feature'}</Text>
                  </Pressable>
                </>
              ) : (
                <View style={styles.cardBody}>
                  <Pressable
                    accessibilityRole="link"
                    accessibilityLabel={product.name}
                    onPress={() =>
                      router.push({ pathname: '/brand/product/[productId]', params: { productId: product.id } })
                    }
                    style={styles.cardOpen}>
                    {product.imageUrl ? (
                      <Image source={{ uri: product.imageUrl }} style={styles.photo} />
                    ) : (
                      <View style={styles.photo} />
                    )}
                    <View style={styles.copy}>
                      <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={1}>
                          {product.name}
                        </Text>
                        {product.isFeatured ? (
                          <View style={styles.badge}>
                            <Text style={styles.badgeText}>Featured</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.meta} numberOfLines={1}>
                        {product.isActive ? 'Visible' : 'Hidden'}
                        {product.price != null ? ` · ${formatPrice(product.price)}` : ''}
                      </Text>
                      {!isBrandBuyUrl(product.affiliateUrl) ? (
                        <Text style={styles.noBuyLink}>No buy link</Text>
                      ) : null}
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={product.isFeatured ? `Unfeature ${product.name}` : `Feature ${product.name}`}
                    disabled={featuringId === product.id}
                    onPress={() => toggleFeatured(product)}
                    style={styles.featureButtonNarrow}>
                    <Text style={styles.featureButtonText}>{product.isFeatured ? 'Unfeature' : 'Feature'}</Text>
                  </Pressable>
                </View>
              )}
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 12, paddingBottom: 120, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: Typeface.display, fontSize: 28, color: Colors.light.primary },
  featuredCount: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  featureError: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.rust },
  icon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  search: {
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 16,
    backgroundColor: Colors.light.backgroundElement,
    fontFamily: Typeface.body,
    color: Colors.light.primary,
  },
  filters: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  chipOn: { backgroundColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.body, color: Colors.light.primary, fontSize: 13 },
  chipTextOn: { color: Colors.light.onPrimary },
  card: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    padding: 10,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
  },
  photo: { width: 64, height: 64, borderRadius: 16, backgroundColor: Colors.light.softBlue },
  cardBody: { flex: 1, minWidth: 0 },
  cardOpen: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  copy: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontFamily: Typeface.bodyStrong, fontSize: 16, color: Colors.light.primary },
  meta: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  noBuyLink: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary, marginTop: 2 },
  badge: {
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.softBlue,
  },
  badgeText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: Colors.light.primary },
  featureButton: { alignSelf: 'flex-start', marginTop: 6, paddingVertical: 4 },
  featureButtonNarrow: { alignSelf: 'flex-start', marginTop: 6, marginLeft: 76, paddingVertical: 4 },
  featureButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gridCard: {
    flexBasis: 220,
    flexGrow: 1,
    maxWidth: 260,
    minWidth: 0,
    padding: 10,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
    gap: 10,
  },
  gridPhoto: {
    width: '100%',
    height: 140,
    borderRadius: 16,
    backgroundColor: Colors.light.softBlue,
  },
  gridOpen: { gap: 10 },
});
