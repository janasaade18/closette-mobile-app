import { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { authErrorMessage } from '@/features/auth/userProfile';
import {
  fetchAllProductsForAdmin,
  hideProductByAdmin,
  setProductFeatured,
  setProductOutOfStock,
  unhideProductByAdmin,
} from '@/features/catalog/api';
import { isOnSale } from '@/features/catalog/sale';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

type ProductFilter = 'all' | 'featured' | 'hidden' | 'out_of_stock' | 'sale';

const FILTERS: { id: ProductFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'featured', label: 'Featured' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'out_of_stock', label: 'Out of stock' },
  { id: 'sale', label: 'On sale' },
];

export default function AdminProductsScreen() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [query, setQuery] = useState(params.q ?? '');
  const [filter, setFilter] = useState<ProductFilter>('all');
  const [hidingId, setHidingId] = useState<string | null>(null);
  const [hideReason, setHideReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setProducts(await fetchAllProductsForAdmin());
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: 'admin-products-live',
    tables: ['brand_products', 'brands'],
    onChange: () => void load(),
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (filter === 'featured' && !p.isFeatured) return false;
      if (filter === 'hidden' && !p.hiddenByAdmin) return false;
      if (filter === 'out_of_stock' && !p.outOfStock) return false;
      if (filter === 'sale' && !isOnSale(p)) return false;
      if (!q) return true;
      return `${p.name} ${p.brandName} ${p.category ?? ''}`.toLowerCase().includes(q);
    });
  }, [products, query, filter]);

  const replaceProduct = (updated: CatalogProduct) => {
    setProducts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const handleHideImmediate = async (productId: string, reason = 'Hidden by Closette') => {
    setBusyId(productId);
    setActionError(null);
    try {
      const updated = await hideProductByAdmin(productId, reason);
      replaceProduct(updated);
      setHidingId(null);
      setHideReason('');
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStock = async (product: CatalogProduct) => {
    setBusyId(product.id);
    setActionError(null);
    try {
      const updated = await setProductOutOfStock(product.id, !product.outOfStock);
      replaceProduct(updated);
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleUnhide = async (productId: string) => {
    setBusyId(productId);
    setActionError(null);
    try {
      const updated = await unhideProductByAdmin(productId);
      replaceProduct(updated);
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleUnfeature = async (productId: string) => {
    setBusyId(productId);
    setActionError(null);
    try {
      const updated = await setProductFeatured(productId, false);
      replaceProduct(updated);
    } catch (err) {
      setActionError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <Text style={styles.title}>Products</Text>
          <Text style={styles.subtitle}>Moderate products across all brands</Text>
        </View>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by product name or brand"
          placeholderTextColor={Colors.light.textSecondary}
          style={styles.search}
        />

        <View style={styles.filters}>
          {FILTERS.map((item) => {
            const on = filter === item.id;
            return (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                onPress={() => setFilter(item.id)}
                style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {actionError ? <Text style={styles.error}>{actionError}</Text> : null}

        {loading ? <StatusBlock title="Loading products" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not load products"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}
        {!loading && !error && visible.length === 0 ? (
          <StatusBlock title="No matching products" />
        ) : null}

        <View style={styles.list}>
          {visible.map((product) => {
            const busy = busyId === product.id;
            const onSale = isOnSale(product);
            const isHiding = hidingId === product.id;
            return (
              <View key={product.id} style={styles.card}>
                <View style={styles.rowTop}>
                  {product.imageUrl ? (
                    <Image source={{ uri: product.imageUrl }} style={styles.thumb} />
                  ) : (
                    <View style={styles.thumb} />
                  )}
                  <View style={styles.copy}>
                    <View style={styles.badges}>
                      <Text style={styles.name} numberOfLines={1}>
                        {product.name}
                      </Text>
                      {product.isFeatured ? (
                        <View style={styles.pillNeutral}>
                          <Text style={styles.pillNeutralText}>Featured</Text>
                        </View>
                      ) : null}
                      {onSale ? (
                        <View style={styles.pillSale}>
                          <Text style={styles.pillSaleText}>Sale</Text>
                        </View>
                      ) : null}
                      {product.hiddenByAdmin ? (
                        <View style={styles.pillHidden}>
                          <Text style={styles.pillHiddenText}>Hidden</Text>
                        </View>
                      ) : null}
                      {product.outOfStock ? (
                        <View style={styles.pillHidden}>
                          <Text style={styles.pillHiddenText}>Out of stock</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.meta}>
                      {product.brandName} · {product.category ?? 'Uncategorized'}
                      {product.price != null ? ` · ${formatPrice(product.price)}` : ''}
                      {onSale && product.salePrice != null
                        ? ` → ${formatPrice(product.salePrice)}`
                        : ''}
                    </Text>
                    {product.hiddenByAdmin ? (
                      <Text style={styles.hiddenReason}>
                        Reason: {product.hiddenReason ?? 'Hidden by Closette'}
                      </Text>
                    ) : null}
                  </View>
                </View>

                <View style={styles.actions}>
                  {product.hiddenByAdmin ? (
                    <>
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => void handleUnhide(product.id)}
                        style={[styles.smallPrimary, busy && styles.disabled]}>
                        <Text style={styles.smallPrimaryText}>Unhide</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => {
                          setHidingId(isHiding ? null : product.id);
                          setHideReason(product.hiddenReason ?? '');
                        }}
                        style={[styles.smallGhost, busy && styles.disabled]}>
                        <Text style={styles.smallGhostText}>
                          {isHiding ? 'Close reason' : 'Edit reason'}
                        </Text>
                      </Pressable>
                    </>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void handleHideImmediate(product.id)}
                      style={[styles.smallDanger, busy && styles.disabled]}>
                      <Text style={styles.smallDangerText}>Hide</Text>
                    </Pressable>
                  )}

                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void handleToggleStock(product)}
                    style={[styles.smallGhost, busy && styles.disabled]}>
                    <Text style={styles.smallGhostText}>
                      {product.outOfStock ? 'Mark in stock' : 'Out of stock'}
                    </Text>
                  </Pressable>

                  {product.isFeatured ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() => void handleUnfeature(product.id)}
                      style={[styles.smallGhost, busy && styles.disabled]}>
                      <Text style={styles.smallGhostText}>Unfeature</Text>
                    </Pressable>
                  ) : null}
                </View>

                {isHiding ? (
                  <View style={styles.hideForm}>
                    <TextInput
                      value={hideReason}
                      onChangeText={(v) => {
                        setHideReason(v);
                        setActionError(null);
                      }}
                      placeholder="Optional moderation reason shown to the brand"
                      placeholderTextColor={Colors.light.textSecondary}
                      style={styles.reasonInput}
                      onSubmitEditing={() =>
                        void handleHideImmediate(
                          product.id,
                          hideReason.trim() || 'Hidden by Closette',
                        )
                      }
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={() =>
                        void handleHideImmediate(
                          product.id,
                          hideReason.trim() || 'Hidden by Closette',
                        )
                      }
                      style={[styles.smallPrimary, busy && styles.disabled]}>
                      <Text style={styles.smallPrimaryText}>Save reason</Text>
                    </Pressable>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 48, gap: 14 },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, marginTop: 2 },
  search: {
    height: 44,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
    paddingHorizontal: 14,
    fontFamily: Typeface.body,
    fontSize: 15,
    color: Colors.light.primary,
  },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipOn: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  chipTextOn: { color: Colors.light.onPrimary },
  error: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#B42318' },
  list: { gap: 10 },
  card: {
    borderRadius: 22,
    padding: 16,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: Colors.light.softBlue },
  copy: { flex: 1, gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  name: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  meta: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  hiddenReason: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#B42318' },
  pillNeutral: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: Colors.light.softBlue },
  pillNeutralText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: Colors.light.primary },
  pillSale: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: '#C87941' },
  pillSaleText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: '#FFFFFF' },
  pillHidden: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: '#FEE4E2' },
  pillHiddenText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: '#B42318' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  smallPrimary: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPrimaryText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.onPrimary },
  smallGhost: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallGhostText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  smallDanger: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: '#F3C6C6',
    backgroundColor: '#FFF5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallDangerText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
  hideForm: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  reasonInput: {
    flex: 1,
    minWidth: 200,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
    paddingHorizontal: 12,
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.primary,
  },
  disabled: { opacity: 0.45 },
});
