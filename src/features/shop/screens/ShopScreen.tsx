import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip, ClosetButton, Drawer, IconButton, Icons, LitBox, PageHeading, SectionTitle } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { fetchActiveBrands, fetchActiveCatalog, fetchFeaturedProducts } from '@/features/catalog/api';
import { isOnSale } from '@/features/catalog/sale';
import { useCatalogResource } from '@/features/catalog/useCatalogResource';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { ClosetSearchField } from '@/features/closet/components/ClosetSearchField';
import { CartButton } from '@/features/orders/components/CartButton';
import { FloatingCartButton } from '@/features/orders/components/FloatingCartButton';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import { FeaturedProductCard } from '@/features/shop/components/FeaturedProductCard';
import { FeaturedProductSheet, type SheetSource } from '@/features/shop/components/FeaturedProductSheet';
import { SizeFitLabel } from '@/features/shop/components/SizeFitLabel';
import { sizeFit, sortBySizeFit } from '@/features/shop/sizeFit';
import { isTryOnCategory } from '@/features/tryon/slots';

const baseCategories = ['Shoes', 'Tops', 'Bottoms', 'Bags'] as const;
const extraCategories = ['Outerwear', 'Dresses', 'Accessories'] as const;
type ShopCategory = (typeof baseCategories)[number] | (typeof extraCategories)[number];

const categoryIcons = {
  Shoes: { ios: 'shoe', android: 'steps', web: 'steps' },
  Tops: { ios: 'tshirt', android: 'checkroom', web: 'checkroom' },
  Bottoms: { ios: 'figure.walk', android: 'apparel', web: 'apparel' },
  Bags: { ios: 'bag', android: 'shopping_bag', web: 'shopping_bag' },
  Outerwear: { ios: 'cloud', android: 'checkroom', web: 'checkroom' },
  Dresses: { ios: 'tshirt', android: 'apparel', web: 'apparel' },
  Accessories: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
} as const;

/** Products without a category sit with the shoes. */
const categoryOf = (product: CatalogProduct) => product.category ?? 'Shoes';

export default function ShopScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const catalog = useCatalogResource(fetchActiveCatalog);
  const featuredCatalog = useCatalogResource(fetchFeaturedProducts);
  const brandList = useCatalogResource(fetchActiveBrands);

  useRealtimeRefresh({
    channel: 'shop-live',
    tables: ['brand_products', 'brands'],
    onChange: () => {
      void catalog.reload();
      void featuredCatalog.reload();
      void brandList.reload();
    },
  });
  const [refreshing, setRefreshing] = useState(false);
  const pullRefresh = async () => {
    setRefreshing(true);
    await Promise.all([catalog.reload(), featuredCatalog.reload(), brandList.reload()]);
    setRefreshing(false);
  };
  const [pickedCategory, setPickedCategory] = useState<ShopCategory | null>(null);
  const [brand, setBrand] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [opened, setOpened] = useState<{ product: CatalogProduct; source: SheetSource } | null>(null);
  const openFeatured = (product: CatalogProduct) => setOpened({ product, source: 'featured' });
  const openItem = (product: CatalogProduct) => setOpened({ product, source: 'shop' });

  const products = catalog.data;

  const categories = useMemo(() => {
    const used = new Set(products.map(categoryOf));
    return [...baseCategories, ...extraCategories.filter((item) => used.has(item))];
  }, [products]);

  const category =
    pickedCategory ??
    categories.find((item) => products.some((product) => categoryOf(product) === item)) ??
    'Shoes';

  const selectedBrand = useMemo(
    () => (brand ? brandList.data.find((b) => b.name === brand) ?? null : null),
    [brand, brandList.data],
  );

  const sortedFeaturedCatalog = useMemo(
    () => sortBySizeFit(featuredCatalog.data, (item) => sizeFit(item, profile)),
    [featuredCatalog.data, profile],
  );

  const selectedBrandFeatured = useMemo(() => {
    if (!selectedBrand) return [];
    const list = catalog.data.filter(
      (item) => item.brandId === selectedBrand.id && item.isFeatured,
    );
    return sortBySizeFit(list, (item) => sizeFit(item, profile));
  }, [catalog.data, selectedBrand, profile]);

  const search = query.trim().toLowerCase();
  const visibleProducts = useMemo(() => {
    const filtered = products.filter((item) => {
      const matchesCategory = search || brand ? true : categoryOf(item) === category;
      const matchesSearch =
        !search || [item.name, item.brandName, categoryOf(item)].join(' ').toLowerCase().includes(search);
      return matchesCategory && matchesSearch && (!brand || item.brandName === brand);
    });
    return sortBySizeFit(filtered, (item) => sizeFit(item, profile));
  }, [products, category, brand, search, profile]);

  const partnerPick = useMemo(() => {
    const candidates = products.filter((item) => categoryOf(item) === category);
    return sortBySizeFit(candidates, (item) => sizeFit(item, profile))[0] ?? null;
  }, [products, category, profile]);

  const tryOnFor = (item: CatalogProduct) =>
    isTryOnCategory(categoryOf(item))
      ? () => router.push({ pathname: '/see-it-on-me', params: { product: item.id } })
      : undefined;
  const pickTryOn = partnerPick ? tryOnFor(partnerPick) : undefined;

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void pullRefresh()}
            tintColor={Closet.brass}
          />
        }
        contentContainerStyle={styles.content}>
        <PageHeading title="Shop" subtitle="Picked from Lebanese brands" right={<CartButton />} />

        <ClosetSearchField
          value={query}
          onChangeText={setQuery}
          placeholder="Search products and brands"
          right={
            query ? (
              <IconButton icon={Icons.close} label="Clear search" size={34} onPress={() => setQuery('')} />
            ) : null
          }
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.brands}>
          <BrandCircle mark="All" name="All brands" on={!brand} onPress={() => setBrand(null)} />
          {brandList.data.map((item) => (
            <BrandCircle
              key={item.id}
              mark={item.name.trim().slice(0, 1).toUpperCase() || '•'}
              name={item.name}
              on={brand === item.name}
              onPress={() => setBrand(brand === item.name ? null : item.name)}
            />
          ))}
        </ScrollView>

        {selectedBrand ? (
          <View style={styles.group}>
            <Drawer
              title={selectedBrand.name}
              subtitle={selectedBrandFeatured.length ? 'Featured picks, and their whole page' : 'See their whole page'}
              accessibilityLabel={`View ${selectedBrand.name}`}
              onPress={() =>
                router.push({ pathname: '/brands/[brandId]', params: { brandId: selectedBrand.id } })
              }
            />
            {selectedBrandFeatured.length ? (
              <ProductRow products={selectedBrandFeatured} onOpen={openFeatured} />
            ) : null}
          </View>
        ) : null}

        {!search && !brand && !featuredCatalog.loading && !featuredCatalog.error && sortedFeaturedCatalog.length > 0 ? (
          <View style={styles.group}>
            <SectionTitle title="Featured" />
            <ProductRow products={sortedFeaturedCatalog} onOpen={openFeatured} />
          </View>
        ) : null}

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.bleed}
          contentContainerStyle={styles.chips}>
          {categories.map((item) => (
            <Chip
              key={item}
              label={item}
              icon={categoryIcons[item]}
              on={category === item}
              onPress={() => {
                setPickedCategory(item);
                setBrand(null);
              }}
            />
          ))}
        </ScrollView>

        {partnerPick && !search && !brand ? (
          <LitBox shelf>
            <View style={styles.pick}>
              <View style={styles.pickWords}>
                <Text style={styles.pickLabel}>Partner pick</Text>
                <Text style={styles.pickName} numberOfLines={3}>
                  {partnerPick.name}
                </Text>
                <Text style={styles.pickMeta} numberOfLines={2}>
                  {partnerPick.brandName}
                  {'\n'}
                  {formatPrice(isOnSale(partnerPick) ? partnerPick.salePrice : partnerPick.price)}
                </Text>
                <SizeFitLabel fit={sizeFit(partnerPick, profile)} />
                <View style={styles.pickActions}>
                  <ClosetButton
                    label="View"
                    kind="navy"
                    compact
                    accessibilityLabel={`View ${partnerPick.name}`}
                    onPress={() => openItem(partnerPick)}
                  />
                  {pickTryOn ? (
                    <IconButton icon={Icons.person} tone="linen" label={`Try on ${partnerPick.name}`} onPress={pickTryOn} />
                  ) : null}
                </View>
              </View>
              {partnerPick.imageUrl ? (
                <Image
                  source={{ uri: partnerPick.imageUrl }}
                  style={styles.pickPhoto}
                  contentFit="contain"
                  transition={150}
                  recyclingKey={partnerPick.id}
                />
              ) : null}
            </View>
          </LitBox>
        ) : null}

        {search || selectedBrand ? (
          <SectionTitle title={search ? 'Search results' : `More from ${selectedBrand?.name}`} />
        ) : null}
        {visibleProducts.length ? (
          <View style={styles.grid}>
            {visibleProducts.map((item) => (
              <FeaturedProductCard
                key={item.id}
                product={item}
                onPress={() => openItem(item)}
                onTryOn={item.outOfStock ? undefined : tryOnFor(item)}
                style={styles.gridItem}
              />
            ))}
          </View>
        ) : (
          <Text style={styles.empty}>
            {catalog.loading
              ? 'Loading products…'
              : products.length || !catalog.error
                ? 'Nothing here. Try another search or brand.'
                : `${catalog.error} Pull down to try again.`}
          </Text>
        )}
      </ScrollView>
      <FeaturedProductSheet
        product={opened?.product ?? null}
        source={opened?.source ?? 'shop'}
        onClose={() => setOpened(null)}
      />
      <FloatingCartButton bottom={108} />
    </SafeAreaView>
  );
}

function BrandCircle({
  mark,
  name,
  on,
  onPress,
}: {
  mark: string;
  name: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={mark === 'All' ? name : `Filter by ${name}`}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={styles.brand}>
      <View style={[styles.brandCircle, on && styles.brandCircleOn]}>
        <Text style={mark === 'All' ? styles.brandAll : styles.brandMark}>{mark}</Text>
      </View>
      <Text style={[styles.brandName, on && styles.brandNameOn]} numberOfLines={1}>
        {name}
      </Text>
    </Pressable>
  );
}

function ProductRow({
  products,
  onOpen,
}: {
  products: CatalogProduct[];
  onOpen: (product: CatalogProduct) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.bleed}
      contentContainerStyle={styles.row}>
      {products.map((item) => (
        <FeaturedProductCard key={item.id} product={item} onPress={() => onOpen(item)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  content: { paddingHorizontal: PageGutter, paddingTop: 8, paddingBottom: 132, gap: 20 },
  bleed: { marginHorizontal: -PageGutter },
  brands: { gap: 14, paddingHorizontal: PageGutter },
  brand: { width: 66, alignItems: 'center', gap: 6 },
  brandCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Closet.linen,
    backgroundColor: Closet.lining,
  },
  brandCircleOn: { borderColor: Closet.brass, ...Surface.brass },
  brandMark: { ...Type.title, color: Closet.ink },
  brandAll: { ...Type.label, color: Closet.ink },
  brandName: { ...Type.tiny, color: Closet.muted, textAlign: 'center' },
  brandNameOn: { color: Closet.brassLight },
  group: { gap: 14 },
  chips: { gap: 8, paddingHorizontal: PageGutter },
  row: { gap: 14, paddingHorizontal: PageGutter },
  pick: { minHeight: 236, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 20 },
  pickWords: { flex: 1, gap: 4 },
  pickLabel: { ...Type.tiny, color: Closet.brassInk },
  pickName: { ...Type.title, color: Closet.ink },
  pickMeta: { ...Type.small, color: Closet.mutedInk },
  pickActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  pickPhoto: { width: '44%', height: 200 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 20 },
  gridItem: { width: '47.8%' },
  empty: { ...Type.body, color: Closet.muted, textAlign: 'center', paddingVertical: 28 },
});
