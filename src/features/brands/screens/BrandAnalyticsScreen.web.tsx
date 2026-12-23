import { useCallback, useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import {
  analyticsDateWindow,
  buildAnalyticsCsv,
  downloadCsvWeb,
  fetchBrandProductStats,
  fetchSalesBySource,
  formatConversion,
  summarizeProductStats,
  type AnalyticsRange,
  type ProductStatRow,
  type SourceSales,
} from '@/features/brands/analyticsApi';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import {
  fetchBrandRevenueSummary,
  formatCurrency,
  type BrandRevenueSummary,
} from '@/features/orders/ordersApi';
import { usePortalLayout } from '@/features/portal/useLayout';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

const RANGES: { id: AnalyticsRange; label: string }[] = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
];

type StatusFilter = 'all' | 'featured' | 'active' | 'hidden' | 'active_events';
type SortBy = 'views' | 'cartAdds' | 'ordersPaid' | 'conversion' | 'tryOns' | 'museSuggestions' | 'name';

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'featured', label: 'Featured' },
  { id: 'active', label: 'Live' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'active_events', label: 'Has activity' },
];

const SORT_OPTIONS: { id: SortBy; label: string }[] = [
  { id: 'views', label: 'Views' },
  { id: 'cartAdds', label: 'Added to cart' },
  { id: 'ordersPaid', label: 'Paid orders' },
  { id: 'conversion', label: 'Conversion' },
  { id: 'tryOns', label: 'Try-ons' },
  { id: 'museSuggestions', label: 'Muse' },
  { id: 'name', label: 'Name' },
];

export default function BrandAnalyticsScreen() {
  const router = useRouter();
  const { brandId, brandActive } = useAuth();
  const { isWide } = usePortalLayout();
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const [productFilter, setProductFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortBy>('views');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<ProductStatRow[]>([]);
  const [revenue, setRevenue] = useState<BrandRevenueSummary>({
    orderCount: 0,
    unitsSold: 0,
    totalRevenue: 0,
  });
  const [sources, setSources] = useState<SourceSales[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!brandId) return;
    setLoading(true);
    try {
      setError(null);
      const win = analyticsDateWindow(range);
      const [stats, rev, bySource] = await Promise.all([
        fetchBrandProductStats(brandId, range, win),
        fetchBrandRevenueSummary(brandId, { from: win.from, to: win.to }),
        fetchSalesBySource(brandId, win),
      ]);
      setRows(stats);
      setRevenue(rev);
      setSources(bySource);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [brandId, range]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: `brand-analytics-${brandId ?? 'none'}`,
    tables: ['product_events', 'brand_products', 'product_orders'],
    onChange: () => void load(),
    enabled: Boolean(brandId),
  });

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) {
      if (row.category) set.add(row.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((row) => {
      if (productFilter !== 'all' && row.productId !== productFilter) return false;
      if (categoryFilter !== 'all' && (row.category ?? '') !== categoryFilter) return false;
      if (statusFilter === 'featured' && !row.isFeatured) return false;
      if (statusFilter === 'active' && !row.isActive) return false;
      if (statusFilter === 'hidden' && row.isActive) return false;
      if (
        statusFilter === 'active_events' &&
        row.views + row.cartAdds + row.ordersPaid + row.tryOns + row.museSuggestions === 0
      ) {
        return false;
      }
      if (!q) return true;
      return `${row.productName} ${row.category ?? ''}`.toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.productName.localeCompare(b.productName);
      if (b[sortBy] !== a[sortBy]) return b[sortBy] - a[sortBy];
      return a.productName.localeCompare(b.productName);
    });
  }, [rows, productFilter, categoryFilter, statusFilter, query, sortBy]);

  const summary = useMemo(() => summarizeProductStats(filteredRows), [filteredRows]);

  const hasProductFilters =
    productFilter !== 'all' ||
    categoryFilter !== 'all' ||
    statusFilter !== 'all' ||
    query.trim() !== '' ||
    sortBy !== 'views';

  const resetFilters = () => {
    setProductFilter('all');
    setCategoryFilter('all');
    setStatusFilter('all');
    setQuery('');
    setSortBy('views');
  };

  const handleExport = () => {
    const csv = buildAnalyticsCsv(filteredRows);
    downloadCsvWeb(`closette-analytics-${range}.csv`, csv);
  };

  if (!brandActive) return <InactiveBrandNotice />;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Analytics</Text>
            <Text style={styles.subtitle}>Performance per product</Text>
          </View>
          <View style={styles.headerActions}>
            {hasProductFilters ? (
              <Pressable
                accessibilityRole="button"
                onPress={resetFilters}
                style={styles.resetButton}>
                <Text style={styles.resetText}>Reset filters</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={loading || filteredRows.length === 0}
              onPress={handleExport}
              style={[
                styles.exportButton,
                (loading || filteredRows.length === 0) && styles.exportDisabled,
              ]}>
              <Text style={styles.exportText}>Export CSV</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.filterGroup}>
          <Text style={styles.filterLabel}>Time range</Text>
          <View style={styles.ranges}>
            {RANGES.map((item) => {
              const active = range === item.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() => setRange(item.id)}
                  style={[styles.chip, active && styles.chipActive]}>
                  <Text style={[styles.chipText, active && styles.chipTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search products by name or category"
          placeholderTextColor={Colors.light.textSecondary}
          style={styles.search}
        />

        {rows.length > 0 ? (
          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Product</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.ranges}>
              <Pressable
                onPress={() => setProductFilter('all')}
                style={[styles.chip, productFilter === 'all' && styles.chipActive]}>
                <Text
                  style={[
                    styles.chipText,
                    productFilter === 'all' && styles.chipTextActive,
                  ]}>
                  All products ({rows.length})
                </Text>
              </Pressable>
              {rows.map((item) => {
                const active = productFilter === item.productId;
                return (
                  <Pressable
                    key={item.productId}
                    onPress={() => setProductFilter(active ? 'all' : item.productId)}
                    style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {item.productName}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {categories.length > 0 ? (
          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Category</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.ranges}>
              <Pressable
                onPress={() => setCategoryFilter('all')}
                style={[styles.chip, categoryFilter === 'all' && styles.chipActive]}>
                <Text
                  style={[
                    styles.chipText,
                    categoryFilter === 'all' && styles.chipTextActive,
                  ]}>
                  All categories
                </Text>
              </Pressable>
              {categories.map((cat) => {
                const active = categoryFilter === cat;
                return (
                  <Pressable
                    key={cat}
                    onPress={() => setCategoryFilter(active ? 'all' : cat)}
                    style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.filterSplit}>
          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Status</Text>
            <View style={styles.ranges}>
              {STATUS_FILTERS.map((item) => {
                const active = statusFilter === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setStatusFilter(item.id)}
                    style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Sort by</Text>
            <View style={styles.ranges}>
              {SORT_OPTIONS.map((item) => {
                const active = sortBy === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setSortBy(item.id)}
                    style={[styles.chip, active && styles.chipActive]}>
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        {loading ? <StatusBlock title="Loading analytics" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not load analytics"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}

        {!loading && !error ? (
          <>
            <View style={styles.summaryStrip}>
              <MiniMetric label="Total revenue" value={formatCurrency(revenue.totalRevenue)} />
              <MiniMetric label="Orders" value={String(revenue.orderCount)} />
              <MiniMetric label="Matching products" value={String(filteredRows.length)} />
              <MiniMetric label="Views" value={String(summary.views)} />
              <MiniMetric label="Added to cart" value={String(summary.cartAdds)} />
              <MiniMetric label="Orders placed" value={String(summary.ordersPlaced)} />
              <MiniMetric label="Paid" value={String(summary.ordersPaid)} />
              <MiniMetric label="Conversion" value={formatConversion(summary.ordersPaid, summary.views)} />
              <MiniMetric label="Try-ons" value={String(summary.tryOns)} />
              <MiniMetric label="Muse suggestions" value={String(summary.museSuggestions)} />
            </View>

            {sources.length > 0 ? (
              <View style={styles.sources}>
                <Text style={styles.sourcesTitle}>Where paid orders came from</Text>
                {sources.map((item) => (
                  <View key={item.source} style={styles.sourceRow}>
                    <Text style={styles.sourceName}>{item.source}</Text>
                    <Text style={styles.sourceValue}>
                      {item.orders} {item.orders === 1 ? 'order' : 'orders'} · {formatCurrency(item.sales)}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {filteredRows.length === 0 ? (
              <StatusBlock
                title={rows.length === 0 ? 'No products yet' : 'No matching products'}
                body={
                  rows.length === 0
                    ? 'Add products in Catalog to start tracking views, orders, try-ons, and Muse suggestions.'
                    : 'Adjust or reset your product filters to view analytics.'
                }
              />
            ) : isWide ? (
              <View style={styles.table}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.th, styles.colProduct]}>Product</Text>
                  <Text style={[styles.th, styles.colNum]}>Views</Text>
                  <Text style={[styles.th, styles.colNum]}>In cart</Text>
                  <Text style={[styles.th, styles.colNum]}>Placed</Text>
                  <Text style={[styles.th, styles.colNum]}>Paid</Text>
                  <Text style={[styles.th, styles.colNum]}>Conversion</Text>
                  <Text style={[styles.th, styles.colNum]}>Try-ons</Text>
                  <Text style={[styles.th, styles.colNum]}>Muse</Text>
                </View>
                {filteredRows.map((row) => (
                  <Pressable
                    key={row.productId}
                    accessibilityRole="link"
                    onPress={() =>
                      router.push({
                        pathname: '/brand/product/[productId]',
                        params: { productId: row.productId },
                      })
                    }
                    style={styles.tableRow}>
                    <View style={[styles.productCell, styles.colProduct]}>
                      {row.imageUrl ? (
                        <Image source={{ uri: row.imageUrl }} style={styles.thumb} />
                      ) : (
                        <View style={styles.thumb} />
                      )}
                      <View style={styles.productCopy}>
                        <Text style={styles.productName} numberOfLines={1}>
                          {row.productName}
                        </Text>
                        <Text style={styles.productMeta} numberOfLines={1}>
                          {row.category ?? 'Uncategorized'} · {row.isActive ? 'Live' : 'Hidden'}
                          {row.isFeatured ? ' · Featured' : ''}
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.td, styles.colNum]}>{row.views}</Text>
                    <Text style={[styles.td, styles.colNum]}>{row.cartAdds}</Text>
                    <Text style={[styles.td, styles.colNum]}>{row.ordersPlaced}</Text>
                    <Text style={[styles.tdStrong, styles.colNum]}>{row.ordersPaid}</Text>
                    <Text style={[styles.td, styles.colNum]}>
                      {formatConversion(row.ordersPaid, row.views)}
                    </Text>
                    <Text style={[styles.td, styles.colNum]}>{row.tryOns}</Text>
                    <Text style={[styles.td, styles.colNum]}>{row.museSuggestions}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={styles.cards}>
                {filteredRows.map((row) => (
                  <Pressable
                    key={row.productId}
                    accessibilityRole="link"
                    onPress={() =>
                      router.push({
                        pathname: '/brand/product/[productId]',
                        params: { productId: row.productId },
                      })
                    }
                    style={styles.card}>
                    <View style={styles.productCell}>
                      {row.imageUrl ? (
                        <Image source={{ uri: row.imageUrl }} style={styles.thumb} />
                      ) : (
                        <View style={styles.thumb} />
                      )}
                      <View style={styles.productCopy}>
                        <Text style={styles.productName} numberOfLines={1}>
                          {row.productName}
                        </Text>
                        <Text style={styles.productMeta} numberOfLines={1}>
                          {row.category ?? 'Uncategorized'} · {row.isActive ? 'Live' : 'Hidden'}
                          {row.isFeatured ? ' · Featured' : ''}
                        </Text>
                      </View>
                    </View>
                    <View style={styles.cardMetrics}>
                      <MiniMetric label="Views" value={String(row.views)} />
                      <MiniMetric label="In cart" value={String(row.cartAdds)} />
                      <MiniMetric label="Paid" value={String(row.ordersPaid)} />
                      <MiniMetric label="Try-ons" value={String(row.tryOns)} />
                      <MiniMetric label="Muse" value={String(row.museSuggestions)} />
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.miniMetric}>
      <Text style={styles.miniLabel}>{label}</Text>
      <Text style={styles.miniValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sources: {
    padding: 18,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 10,
  },
  sourcesTitle: { fontFamily: Typeface.display, fontSize: 18, color: Colors.light.primary },
  sourceRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  sourceName: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.primary },
  sourceValue: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 48, gap: 14 },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: {
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.textSecondary,
    marginTop: 2,
  },
  resetButton: {
    height: 42,
    paddingHorizontal: 16,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  exportButton: {
    height: 42,
    paddingHorizontal: 18,
    borderRadius: 21,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportDisabled: { opacity: 0.45 },
  exportText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.onPrimary },
  search: {
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
    paddingHorizontal: 16,
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.primary,
  },
  filterGroup: { gap: 6 },
  filterSplit: { gap: 12 },
  filterLabel: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.textSecondary },
  ranges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  chipActive: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  chipText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  chipTextActive: { color: Colors.light.onPrimary },
  summaryStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  miniMetric: {
    minWidth: 110,
    flexGrow: 1,
    borderRadius: 18,
    padding: 14,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 4,
  },
  miniLabel: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  miniValue: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.primary },
  table: {
    borderRadius: 22,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.light.border,
  },
  th: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.textSecondary },
  td: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.primary, textAlign: 'right' },
  tdStrong: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 14,
    color: Colors.light.primary,
    textAlign: 'right',
  },
  colProduct: { flex: 3, minWidth: 200 },
  colNum: { flex: 1, textAlign: 'right' },
  productCell: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: Colors.light.softBlue },
  productCopy: { flex: 1, minWidth: 0 },
  productName: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  productMeta: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  cards: { gap: 12 },
  card: {
    borderRadius: 20,
    padding: 14,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  cardMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
