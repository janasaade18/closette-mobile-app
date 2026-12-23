import { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SymbolView } from 'expo-symbols';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { fetchActiveBrands, fetchActiveCatalog, fetchFeaturedProducts } from '@/features/catalog/api';
import { isOnSale } from '@/features/catalog/sale';
import { useCatalogResource } from '@/features/catalog/useCatalogResource';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { FloatingCartButton } from '@/features/orders/components/FloatingCartButton';
import { useCart } from '@/features/orders/CartContext';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import { isSafeBuyUrl, openBuyLink } from '@/features/shop/buy';
import { FeaturedProductCard } from '@/features/shop/components/FeaturedProductCard';
import { FeaturedProductSheet } from '@/features/shop/components/FeaturedProductSheet';
import { SizeFitLabel } from '@/features/shop/components/SizeFitLabel';
import ShopProductIllustration, { type ShopIllustration } from '@/features/shop/components/ShopProductIllustration';
import { sizeFit, sortBySizeFit, type SizeFit } from '@/features/shop/sizeFit';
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

const looks = [
  { tone: Colors.light.sand, tile: Colors.light.softBlue },
  { tone: Colors.light.blueSlate, tile: Colors.light.sandTile },
  { tone: Colors.light.background, tile: Colors.light.softBlue },
  { tone: Colors.light.navySwatch, tile: Colors.light.sandTile },
];

type ShopItem = ShopIllustration & {
  id: string;
  name: string;
  price: number | null;
  salePrice: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  brand: string;
  mark: string;
  category: string;
  rawCategory: string | null;
  subcategory: string | null;
  sizes: string[];
  tile: string;
  imageUrl: string | null;
  affiliateUrl: string | null;
  outOfStock: boolean;
};

function kindFor(category: string | null): ShopIllustration['kind'] {
  if (category === 'Tops' || category === 'Outerwear' || category === 'Dresses') return 'shirt';
  if (category === 'Bottoms') return 'pants';
  if (category === 'Bags' || category === 'Accessories') return 'bag';
  return 'shoe';
}

function toShopItem(item: CatalogProduct, index: number): ShopItem {
  const look = looks[index % looks.length];
  return {
    id: item.id,
    name: item.name,
    price: item.price,
    salePrice: item.salePrice,
    saleStartsAt: item.saleStartsAt,
    saleEndsAt: item.saleEndsAt,
    brand: item.brandName,
    mark: item.brandName.trim().slice(0, 1).toUpperCase() || '•',
    category: item.category ?? 'Shoes',
    rawCategory: item.category,
    subcategory: item.subcategory,
    sizes: item.sizes,
    tone: look.tone,
    tile: look.tile,
    kind: kindFor(item.category),
    imageUrl: item.imageUrl,
    affiliateUrl: item.affiliateUrl,
    outOfStock: item.outOfStock,
  };
}

function BrandMark({ mark, selected, small = false }: { mark: string; selected?: boolean; small?: boolean }) {
  return (
    <View style={[styles.brandMark, small && styles.smallMark, selected && styles.selectedBrandMark]}>
      <Text style={[styles.brandMarkText, small && styles.smallMarkText, selected && styles.selectedBrandText]}>{mark}</Text>
    </View>
  );
}

export default function ShopScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const { itemCount } = useCart();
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
  const [pickedCategory, setPickedCategory] = useState<ShopCategory | null>(null);
  const [brand, setBrand] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [featuredProduct, setFeaturedProduct] = useState<CatalogProduct | null>(null);

  const products = useMemo(
    () => catalog.data.map((item, index) => toShopItem(item, index)),
    [catalog.data],
  );

  const categories = useMemo(() => {
    const used = new Set(products.map((item) => item.category));
    return [...baseCategories, ...extraCategories.filter((item) => used.has(item))];
  }, [products]);

  const category =
    pickedCategory ??
    categories.find((item) => products.some((product) => product.category === item)) ??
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

  const itemFit = (item: ShopItem): SizeFit =>
    sizeFit({ category: item.rawCategory, subcategory: item.subcategory, sizes: item.sizes }, profile);

  const visibleProducts = useMemo(() => {
    const search = query.trim().toLowerCase();
    const filtered = products.filter((item) => {
      const matchesCategory = search || brand ? true : item.category === category;
      const matchesSearch =
        !search || [item.name, item.brand, item.category].join(' ').toLowerCase().includes(search);
      return matchesCategory && matchesSearch && (!brand || item.brand === brand);
    });
    return sortBySizeFit(filtered, (item) =>
      sizeFit({ category: item.rawCategory, subcategory: item.subcategory, sizes: item.sizes }, profile),
    );
  }, [products, category, brand, query, profile]);

  const featured = useMemo(() => {
    const candidates = products.filter((item) => item.category === category);
    return (
      sortBySizeFit(candidates, (item) =>
        sizeFit({ category: item.rawCategory, subcategory: item.subcategory, sizes: item.sizes }, profile),
      )[0] ?? null
    );
  }, [products, category, profile]);

  const openTryOn = (item: ShopItem) => {
    router.push({ pathname: '/see-it-on-me', params: { product: item.id } });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.screen}>
        <View pointerEvents="none" style={styles.topOrb} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <View style={styles.header}>
            {searchOpen ? (
              <TextInput
                autoFocus
                value={query}
                onChangeText={setQuery}
                placeholder="Search shoes, tops, brands..."
                placeholderTextColor={Colors.light.textSecondary}
                style={styles.searchInput}
              />
            ) : (
              <Text style={styles.title}>{category}</Text>
            )}
            <View style={styles.headerActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open cart (${itemCount} items)`}
                onPress={() => router.push('/cart')}
                style={styles.searchButton}>
                <SymbolView
                  name={{ ios: 'bag', android: 'shopping_bag', web: 'shopping_bag' }}
                  tintColor={Colors.light.primary}
                  size={22}
                />
                {itemCount > 0 ? (
                  <View style={styles.cartBadge}>
                    <Text style={styles.cartBadgeText}>
                      {itemCount > 99 ? '99+' : itemCount}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={searchOpen ? 'Close search' : 'Search products'}
                onPress={() => {
                  setSearchOpen(!searchOpen);
                  if (searchOpen) setQuery('');
                }}
                style={styles.searchButton}>
                <SymbolView
                  name={{
                    ios: searchOpen ? 'xmark' : 'magnifyingglass',
                    android: searchOpen ? 'close' : 'search',
                    web: searchOpen ? 'close' : 'search',
                  }}
                  tintColor={Colors.light.primary}
                  size={23}
                />
              </Pressable>
            </View>
          </View>

          {!featuredCatalog.loading && !featuredCatalog.error && sortedFeaturedCatalog.length > 0 ? (
            <View style={styles.featuredSection}>
              <Text style={styles.sectionTitle}>Featured</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.featuredList}>
                {sortedFeaturedCatalog.map((item) => (
                  <FeaturedProductCard
                    key={item.id}
                    product={item}
                    fit={sizeFit(item, profile)}
                    onPress={() => setFeaturedProduct(item)}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryList}>
            {categories.map((item) => (
              <Pressable
                key={item}
                onPress={() => {
                  setPickedCategory(item);
                  setBrand(null);
                }}
                style={[styles.categoryChip, category === item && styles.activeCategory]}>
                <SymbolView
                  name={categoryIcons[item]}
                  tintColor={category === item ? Colors.light.onPrimary : Colors.light.primary}
                  size={16}
                />
                <Text style={[styles.categoryText, category === item && styles.activeCategoryText]}>{item}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brandList}>
            <Pressable onPress={() => setBrand(null)} style={[styles.allBrand, !brand && styles.selectedAll]}>
              <Text style={[styles.allBrandText, !brand && styles.selectedAllText]}>All</Text>
            </Pressable>
            {brandList.data.map((item) => {
              const mark = item.name.trim().slice(0, 1).toUpperCase() || '•';
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Filter by ${item.name}`}
                  onPress={() => setBrand(brand === item.name ? null : item.name)}>
                  <BrandMark mark={mark} selected={brand === item.name} />
                </Pressable>
              );
            })}
          </ScrollView>

          {selectedBrand ? (
            <View style={styles.brandSpotlight}>
              <View style={styles.brandSpotlightHeader}>
                <View style={styles.brandSpotlightCopy}>
                  <Text style={styles.brandSpotlightTitle}>{selectedBrand.name}</Text>
                  <Text style={styles.brandSpotlightSubtitle}>
                    {selectedBrandFeatured.length > 0
                      ? 'Featured picks'
                      : 'Explore the full brand storefront'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`View ${selectedBrand.name}`}
                  onPress={() =>
                    router.push({
                      pathname: '/brands/[brandId]',
                      params: { brandId: selectedBrand.id },
                    })
                  }
                  style={styles.viewBrandButton}>
                  <Text style={styles.viewBrandButtonText}>View brand</Text>
                </Pressable>
              </View>
              {selectedBrandFeatured.length > 0 ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.featuredList}>
                  {selectedBrandFeatured.map((item) => (
                    <FeaturedProductCard
                      key={item.id}
                      product={item}
                      onPress={() => setFeaturedProduct(item)}
                    />
                  ))}
                </ScrollView>
              ) : (
                <Text style={styles.brandSpotlightEmpty}>
                  No featured products yet — tap View brand to see all products from {selectedBrand.name}.
                </Text>
              )}
            </View>
          ) : null}

          {featured ? (
            <View style={styles.featuredBanner}>
              <View style={styles.bannerOrb} />
              <View style={styles.partnerRow}>
                <BrandMark mark={featured.mark} small />
                <Text style={styles.partnerLabel}>PARTNER PICK</Text>
              </View>
              <Text style={styles.featureName} numberOfLines={2}>
                {featured.name}
              </Text>
              <SizeFitLabel fit={itemFit(featured)} />
              {isTryOnCategory(featured.category) || isSafeBuyUrl(featured.affiliateUrl) ? (
                <View style={styles.featureActions}>
                  {isTryOnCategory(featured.category) ? (
                    <Pressable
                      style={styles.featureTry}
                      onPress={() => openTryOn(featured)}>
                      <Text style={styles.featureTryText}>Try on</Text>
                    </Pressable>
                  ) : null}
                  {isSafeBuyUrl(featured.affiliateUrl) ? (
                    <Pressable
                      style={[styles.featureBuy, !isTryOnCategory(featured.category) && styles.featureBuyWide]}
                      onPress={() =>
                        void openBuyLink({ id: featured.id, affiliateUrl: featured.affiliateUrl }, 'shop')
                      }>
                      <Text style={styles.featureBuyText}>Buy</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          <Text style={styles.sectionTitle}>
            {query.trim()
              ? 'Search results'
              : selectedBrand
                ? `More from ${selectedBrand.name}`
                : 'Featured from brands'}
          </Text>
          {visibleProducts.length ? (
            <View style={styles.productGrid}>
              {visibleProducts.map((item) => (
                <ProductCard
                  key={item.id}
                  item={item}
                  fit={itemFit(item)}
                  onOpen={() => {
                    const match = (catalog.data ?? []).find((p) => p.id === item.id);
                    if (match) setFeaturedProduct(match);
                  }}
                  onTryOn={() => openTryOn(item)}
                  onBuy={() => void openBuyLink({ id: item.id, affiliateUrl: item.affiliateUrl }, 'shop')}
                />
              ))}
            </View>
          ) : (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>
                {catalog.loading ? 'Loading products' : 'No items found. Try another search or brand.'}
              </Text>
            </View>
          )}
        </ScrollView>
      </View>
      <FeaturedProductSheet
        product={featuredProduct}
        buySource="featured"
        onClose={() => setFeaturedProduct(null)}
      />
      <FloatingCartButton bottom={108} />
    </SafeAreaView>
  );
}

function ProductCard({
  item,
  fit,
  onOpen,
  onTryOn,
  onBuy,
}: {
  item: ShopItem;
  fit: SizeFit;
  onOpen: () => void;
  onTryOn: () => void;
  onBuy: () => void;
}) {
  const tryOn = isTryOnCategory(item.category);
  const buy = isSafeBuyUrl(item.affiliateUrl);
  const onSale = isOnSale(item);
  return (
    <View style={styles.productCard}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`View ${item.name}`}
        onPress={onOpen}
        style={[styles.productArt, { backgroundColor: item.tile }]}>
        <View style={styles.productBadge}>
          <BrandMark mark={item.mark} small />
        </View>
        {item.outOfStock ? (
          <View style={styles.outOfStockBadge}>
            <Text style={styles.saleBadgeText}>Out of stock</Text>
          </View>
        ) : onSale ? (
          <View style={styles.saleBadge}>
            <Text style={styles.saleBadgeText}>Sale</Text>
          </View>
        ) : null}
        {item.imageUrl ? (
          <Image
            source={{ uri: item.imageUrl }}
            style={styles.productPhoto}
            contentFit="contain"
            recyclingKey={item.id}
          />
        ) : (
          <ShopProductIllustration item={item} />
        )}
      </Pressable>
      <View style={styles.productDetails}>
        <Text numberOfLines={1} style={styles.productName}>{item.name}</Text>
        {onSale ? (
          <View style={styles.salePrices}>
            <Text style={styles.salePriceText}>{formatPrice(item.salePrice)}</Text>
            <Text style={styles.strikePriceText}>{formatPrice(item.price)}</Text>
          </View>
        ) : (
          <Text style={styles.productPrice}>{formatPrice(item.price)}</Text>
        )}
      </View>
      <Text style={styles.brandName}>{item.brand}</Text>
      <SizeFitLabel fit={fit} />
      {item.outOfStock ? (
        <View style={styles.outOfStockPill}>
          <Text style={styles.outOfStockPillText}>Out of stock</Text>
        </View>
      ) : tryOn || buy ? (
        <View style={styles.cardActions}>
          {tryOn ? (
            <Pressable style={styles.trySmall} onPress={onTryOn}>
              <Text style={styles.trySmallText}>Try on</Text>
            </Pressable>
          ) : null}
          {buy ? (
            <Pressable style={[styles.buySmall, !tryOn && styles.buyWide]} onPress={onBuy}>
              <Text style={styles.buySmallText}>Buy</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.light.canvas },
  screen: { flex: 1, overflow: 'hidden', backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 20, paddingBottom: 125 },
  topOrb: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    right: -40,
    top: -58,
    backgroundColor: Colors.light.warmOrb,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cartBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E15241',
  },
  cartBadgeText: { fontFamily: Typeface.bodyStrong, fontSize: 10, color: '#FFFFFF' },
  title: { fontFamily: Typeface.display, fontSize: 34, lineHeight: 44, color: Colors.light.primary },
  searchButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  searchInput: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    paddingHorizontal: 17,
    backgroundColor: Colors.light.backgroundElement,
    fontFamily: Typeface.body,
    fontSize: 15,
    color: Colors.light.primary,
  },
  featuredSection: { marginBottom: 8 },
  featuredList: { gap: 12, paddingBottom: 8 },
  categoryList: { gap: 8, paddingBottom: 12 },
  categoryChip: {
    paddingHorizontal: 13,
    height: 38,
    flexDirection: 'row',
    gap: 6,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: Colors.light.outlineBlue,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  activeCategory: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  categoryText: { color: Colors.light.primary, fontFamily: Typeface.body, fontSize: 13 },
  activeCategoryText: { color: Colors.light.onPrimary },
  brandList: { gap: 12, alignItems: 'center', paddingBottom: 15 },
  allBrand: {
    width: 60,
    height: 54,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  selectedAll: { backgroundColor: Colors.light.primary },
  allBrandText: { fontFamily: Typeface.body, color: Colors.light.primary },
  selectedAllText: { color: Colors.light.onPrimary },
  brandMark: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  smallMark: { width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.light.backgroundElement },
  selectedBrandMark: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  brandMarkText: { fontFamily: Typeface.display, color: Colors.light.primary, fontSize: 17 },
  smallMarkText: { fontSize: 13 },
  selectedBrandText: { color: Colors.light.onPrimary },
  featuredBanner: {
    minHeight: 156,
    borderRadius: 30,
    overflow: 'hidden',
    padding: 21,
    backgroundColor: Colors.light.primary,
    justifyContent: 'center',
  },
  bannerOrb: {
    position: 'absolute',
    width: 155,
    height: 155,
    right: -20,
    top: -30,
    borderRadius: 80,
    backgroundColor: Colors.light.bannerNavy,
  },
  partnerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 3 },
  partnerLabel: { color: Colors.light.sand, fontFamily: Typeface.bodyStrong, fontSize: 12 },
  featureName: {
    color: Colors.light.onPrimary,
    fontFamily: Typeface.display,
    fontSize: 24,
    marginBottom: 8,
    paddingRight: 24,
  },
  featureActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  featureTry: {
    minWidth: 96,
    height: 39,
    paddingHorizontal: 14,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
  },
  featureTryText: { color: Colors.light.primary, fontFamily: Typeface.body, fontSize: 14 },
  featureBuy: {
    minWidth: 100,
    height: 39,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: Colors.light.onPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureBuyWide: { flexGrow: 1 },
  featureBuyText: { color: Colors.light.onPrimary, fontFamily: Typeface.body, fontSize: 14 },
  sectionTitle: { color: Colors.light.primary, fontFamily: Typeface.display, fontSize: 19, marginTop: 18, marginBottom: 10 },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  productCard: { width: '48%', borderRadius: 26, backgroundColor: Colors.light.backgroundElement, padding: 12 },
  productArt: {
    height: 132,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    padding: 10,
  },
  productPhoto: { width: '100%', height: '100%' },
  productBadge: { position: 'absolute', left: 8, top: 8, zIndex: 1 },
  productDetails: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5, marginTop: 9 },
  productName: { flex: 1, fontFamily: Typeface.body, color: Colors.light.primary, fontSize: 15 },
  productPrice: { fontFamily: Typeface.body, color: Colors.light.primary, fontSize: 15 },
  saleBadge: {
    position: 'absolute',
    right: 8,
    top: 8,
    zIndex: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#C87941',
  },
  saleBadgeText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: '#FFFFFF' },
  outOfStockBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#B42318',
  },
  outOfStockPill: {
    marginTop: 8,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FEE4E2',
  },
  outOfStockPillText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
  brandSpotlight: {
    marginBottom: 16,
    padding: 16,
    borderRadius: 24,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  brandSpotlightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  brandSpotlightCopy: { flex: 1, gap: 2 },
  brandSpotlightTitle: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.primary },
  brandSpotlightSubtitle: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  viewBrandButton: {
    paddingHorizontal: 16,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
  },
  viewBrandButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.onPrimary },
  brandSpotlightEmpty: {
    fontFamily: Typeface.body,
    fontSize: 13,
    lineHeight: 19,
    color: Colors.light.textSecondary,
  },
  salePrices: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  salePriceText: { fontFamily: Typeface.bodyStrong, color: '#B42318', fontSize: 14 },
  strikePriceText: {
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
    fontSize: 12,
    textDecorationLine: 'line-through',
  },
  brandName: { fontFamily: Typeface.body, color: Colors.light.textSecondary, fontSize: 12, marginTop: 1 },
  cardActions: { flexDirection: 'row', gap: 6, marginTop: 8 },
  trySmall: {
    flex: 1,
    height: 36,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
  },
  trySmallText: { color: Colors.light.onPrimary, fontFamily: Typeface.body, fontSize: 13 },
  buySmall: {
    flex: 1,
    height: 36,
    borderRadius: 19,
    borderWidth: 2,
    borderColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buyWide: { flex: 1 },
  buySmallText: { color: Colors.light.primary, fontFamily: Typeface.body, fontSize: 13 },
  empty: { padding: 22, borderRadius: 24, backgroundColor: Colors.light.backgroundElement },
  emptyText: { color: Colors.light.textSecondary, textAlign: 'center', fontFamily: Typeface.body },
});
