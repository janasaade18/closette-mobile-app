import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import {
  fetchAdminDashboardDailySeries,
  fetchAdminDashboardSummary,
  fetchAdminTryOnStatus,
  type AdminDashboardDailyPoint,
  type AdminDashboardSummary,
  type AdminTryOnStatus,
} from '@/features/admin/portalApi';
import { authErrorMessage } from '@/features/auth/userProfile';
import { analyticsDateWindow, type AnalyticsRange } from '@/features/brands/analyticsApi';
import { countPhotosToReview, fetchActiveBrands } from '@/features/catalog/api';
import type { CatalogBrand } from '@/features/catalog/types';
import {
  fetchAdminRevenueByBrand,
  fetchUnreadAdminOrderCount,
  formatCurrency,
  type BrandRevenueRow,
} from '@/features/orders/ordersApi';
import { usePortalLayout } from '@/features/portal/useLayout';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

const REVENUE_RANGES: { id: AnalyticsRange; label: string }[] = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
];

export default function AdminDashboardScreen() {
  const router = useRouter();
  const { isWide } = usePortalLayout();
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [series, setSeries] = useState<AdminDashboardDailyPoint[]>([]);
  const [tryOn, setTryOn] = useState<AdminTryOnStatus | null>(null);
  const [tryOnUnreachable, setTryOnUnreachable] = useState(false);
  const [brands, setBrands] = useState<CatalogBrand[]>([]);
  const [revenueRows, setRevenueRows] = useState<BrandRevenueRow[]>([]);
  const [revenueBrandId, setRevenueBrandId] = useState<string>('all');
  const [revenueRange, setRevenueRange] = useState<AnalyticsRange>('30d');
  const [unreadOrders, setUnreadOrders] = useState(0);
  const [photosToReview, setPhotosToReview] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRevenue = useCallback(async () => {
    try {
      const win = analyticsDateWindow(revenueRange);
      const [rows, unread] = await Promise.all([
        fetchAdminRevenueByBrand({
          brandId: revenueBrandId === 'all' ? null : revenueBrandId,
          from: win.from,
          to: win.to,
        }),
        fetchUnreadAdminOrderCount(),
      ]);
      setRevenueRows(rows);
      setUnreadOrders(unread);
    } catch {
      // keep existing revenue rows if transient failure
    }
  }, [revenueBrandId, revenueRange]);

  const load = useCallback(async () => {
    try {
      setError(null);
      const win = analyticsDateWindow('30d');
      const [nextSummary, nextSeries, brandList] = await Promise.all([
        fetchAdminDashboardSummary(win.from!, win.to),
        fetchAdminDashboardDailySeries(win.from!, win.to),
        fetchActiveBrands(),
      ]);
      setSummary(nextSummary);
      setSeries(nextSeries);
      setBrands(brandList);
      await loadRevenue();
      setPhotosToReview(await countPhotosToReview().catch(() => 0));
      try {
        const status = await fetchAdminTryOnStatus();
        setTryOn(status);
        setTryOnUnreachable(false);
      } catch {
        setTryOn(null);
        setTryOnUnreachable(true);
      }
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [loadRevenue]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Live updates for every platform metric & Needs Attention item.
  useRealtimeRefresh({
    channel: 'admin-dashboard-live',
    tables: [
      'brand_applications',
      'brand_products',
      'brands',
      'product_events',
      'product_orders',
      'tryon_jobs',
    ],
    onChange: () => void load(),
  });

  // Also refresh try-on server status every 30 seconds on the dashboard.
  useEffect(() => {
    const id = setInterval(() => {
      void load();
    }, 30_000);
    return () => clearInterval(id);
  }, [load]);

  const revenueTotals = useMemo(
    () =>
      revenueRows.reduce(
        (acc, row) => ({
          revenue: acc.revenue + row.totalRevenue,
          orders: acc.orders + row.orderCount,
          units: acc.units + row.unitsSold,
        }),
        { revenue: 0, orders: 0, units: 0 },
      ),
    [revenueRows],
  );

  const tryOnOffline = tryOnUnreachable || (tryOn != null && !tryOn.server.online);
  const attentionItems: {
    label: string;
    badge: string;
    href: '/admin/applications' | '/admin/tryon' | '/admin/orders' | '/admin/products?filter=review';
  }[] = [];
  if (photosToReview > 0) {
    attentionItems.push({
      label: `${photosToReview} product ${photosToReview === 1 ? 'photo needs' : 'photos need'} a decision`,
      badge: 'Review',
      href: '/admin/products?filter=review',
    });
  }
  if (unreadOrders > 0) {
    attentionItems.push({
      label: `${unreadOrders} unread customer ${unreadOrders === 1 ? 'order' : 'orders'}`,
      badge: 'View orders',
      href: '/admin/orders',
    });
  }
  if (summary && summary.pendingApplications > 0) {
    attentionItems.push({
      label: `${summary.pendingApplications} pending partner ${
        summary.pendingApplications === 1 ? 'application' : 'applications'
      }`,
      badge: 'Review',
      href: '/admin/applications',
    });
  }
  if (summary && summary.failedTryonsToday > 0) {
    attentionItems.push({
      label: `${summary.failedTryonsToday} failed try-on ${
        summary.failedTryonsToday === 1 ? 'job' : 'jobs'
      } today`,
      badge: 'Inspect',
      href: '/admin/tryon',
    });
  }
  if (tryOnOffline) {
    attentionItems.push({
      label: 'Try-on server is offline',
      badge: 'Check status',
      href: '/admin/tryon',
    });
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Dashboard</Text>
            <Text style={styles.subtitle}>Platform overview · Last 30 days</Text>
          </View>
        </View>

        {loading ? <StatusBlock title="Loading platform overview" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not load dashboard"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}

        {!loading && !error && summary ? (
          <>
            <View style={styles.tiles}>
              <StatTile label="Total users" value={summary.totalUsers} isWide={isWide} />
              <StatTile label="Active brands" value={summary.activeBrands} isWide={isWide} />
              <StatTile label="Live products" value={summary.liveProducts} isWide={isWide} />
              <StatTile label="Paid orders (30d)" value={summary.ordersPaid30d} isWide={isWide} />
              <StatTile label="Try-ons (30d)" value={summary.tryOns30d} isWide={isWide} />
            </View>

            <View style={styles.panel}>
              <View style={styles.revenueHeader}>
                <View>
                  <Text style={styles.panelTitle}>Total revenue</Text>
                  <Text style={styles.panelMeta}>
                    Filter across all brands or inspect a single brand
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.navigate('/admin/orders')}
                  style={styles.attentionBadge}>
                  <Text style={styles.attentionBadgeText}>View all orders</Text>
                </Pressable>
              </View>

              <View style={styles.filterRow}>
                {REVENUE_RANGES.map((r) => (
                  <Pressable
                    key={r.id}
                    onPress={() => setRevenueRange(r.id)}
                    style={[styles.filterChip, revenueRange === r.id && styles.filterChipActive]}>
                    <Text
                      style={[
                        styles.filterChipText,
                        revenueRange === r.id && styles.filterChipTextActive,
                      ]}>
                      {r.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filterRow}>
                <Pressable
                  onPress={() => setRevenueBrandId('all')}
                  style={[
                    styles.filterChip,
                    revenueBrandId === 'all' && styles.filterChipActive,
                  ]}>
                  <Text
                    style={[
                      styles.filterChipText,
                      revenueBrandId === 'all' && styles.filterChipTextActive,
                    ]}>
                    All brands
                  </Text>
                </Pressable>
                {brands.map((brand) => (
                  <Pressable
                    key={brand.id}
                    onPress={() => setRevenueBrandId(brand.id)}
                    style={[
                      styles.filterChip,
                      revenueBrandId === brand.id && styles.filterChipActive,
                    ]}>
                    <Text
                      style={[
                        styles.filterChipText,
                        revenueBrandId === brand.id && styles.filterChipTextActive,
                      ]}>
                      {brand.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>

              <View style={styles.revenueKpis}>
                <View style={styles.revenueKpi}>
                  <Text style={styles.tileLabel}>Revenue</Text>
                  <Text style={styles.revenueBig}>{formatCurrency(revenueTotals.revenue)}</Text>
                </View>
                <View style={styles.revenueKpi}>
                  <Text style={styles.tileLabel}>Orders</Text>
                  <Text style={styles.revenueBig}>{revenueTotals.orders}</Text>
                </View>
                <View style={styles.revenueKpi}>
                  <Text style={styles.tileLabel}>Units sold</Text>
                  <Text style={styles.revenueBig}>{revenueTotals.units}</Text>
                </View>
              </View>

              {revenueRows.length === 0 ? (
                <Text style={styles.allClear}>No orders recorded for this filter yet.</Text>
              ) : (
                <View style={styles.brandRevList}>
                  {revenueRows.map((row) => (
                    <Pressable
                      key={row.brandId}
                      onPress={() =>
                        setRevenueBrandId(revenueBrandId === row.brandId ? 'all' : row.brandId)
                      }
                      style={styles.brandRevRow}>
                      <Text style={styles.brandRevName}>{row.brandName}</Text>
                      <Text style={styles.brandRevMeta}>
                        {row.orderCount} {row.orderCount === 1 ? 'order' : 'orders'} · {row.unitsSold} units
                      </Text>
                      <Text style={styles.brandRevTotal}>{formatCurrency(row.totalRevenue)}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Needs attention</Text>
              {attentionItems.length === 0 ? (
                <Text style={styles.allClear}>
                  Everything looks good — no pending applications, no failed try-on jobs today, and the try-on server is online.
                </Text>
              ) : (
                <View style={styles.attentionList}>
                  {attentionItems.map((item) => (
                    <Pressable
                      key={item.label}
                      accessibilityRole="link"
                      onPress={() => router.navigate(item.href)}
                      style={styles.attentionRow}>
                      <View style={styles.attentionDot} />
                      <Text style={styles.attentionLabel}>{item.label}</Text>
                      <View style={styles.attentionBadge}>
                        <Text style={styles.attentionBadgeText}>{item.badge}</Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Sign-ups per day</Text>
              <Text style={styles.panelMeta}>New accounts over the last 30 days</Text>
              <View style={styles.chartWrap}>
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={series} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={Colors.light.border} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: Colors.light.textSecondary, fontSize: 12 }}
                      minTickGap={24}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: Colors.light.textSecondary, fontSize: 12 }}
                      width={36}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 14,
                        borderColor: Colors.light.border,
                        backgroundColor: Colors.light.backgroundElement,
                        fontSize: 13,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="signups"
                      name="Sign-ups"
                      stroke={Colors.light.primary}
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </View>
            </View>

            <View style={styles.panel}>
              <Text style={styles.panelTitle}>Paid orders and try-ons per day</Text>
              <Text style={styles.panelMeta}>Shopper activity over the last 30 days</Text>
              <View style={styles.chartWrap}>
                <ResponsiveContainer width="100%" height={260}>
                  <LineChart data={series} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke={Colors.light.border} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: Colors.light.textSecondary, fontSize: 12 }}
                      minTickGap={24}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: Colors.light.textSecondary, fontSize: 12 }}
                      width={36}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 14,
                        borderColor: Colors.light.border,
                        backgroundColor: Colors.light.backgroundElement,
                        fontSize: 13,
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: 13 }} />
                    <Line
                      type="monotone"
                      dataKey="ordersPaid"
                      name="Paid orders"
                      stroke="#C87941"
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="tryOns"
                      name="Try-ons"
                      stroke={Colors.light.primary}
                      strokeWidth={2.5}
                      dot={false}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </View>
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function StatTile({ label, value, isWide }: { label: string; value: number; isWide: boolean }) {
  return (
    <View style={[styles.tile, isWide ? styles.tileWide : styles.tileNarrow]}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>{value.toLocaleString()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 48, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, marginTop: 2 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    borderRadius: 22,
    padding: 18,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 6,
  },
  tileWide: { flex: 1, minWidth: 150 },
  tileNarrow: { width: '48%' },
  tileLabel: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  tileValue: { fontFamily: Typeface.display, fontSize: 28, color: Colors.light.primary },
  panel: {
    width: '100%',
    borderRadius: 24,
    padding: 20,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 10,
  },
  panelTitle: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  panelMeta: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  revenueHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  filterChipActive: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  filterChipText: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.primary },
  filterChipTextActive: { fontFamily: Typeface.bodyStrong, color: Colors.light.onPrimary },
  revenueKpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  revenueKpi: {
    flex: 1,
    minWidth: 140,
    padding: 14,
    borderRadius: 16,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 4,
  },
  revenueBig: { fontFamily: Typeface.display, fontSize: 28, color: Colors.light.primary },
  brandRevList: { gap: 8, marginTop: 4 },
  brandRevRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  brandRevName: { flex: 1, fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  brandRevMeta: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  brandRevTotal: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  allClear: { fontFamily: Typeface.body, fontSize: 14, lineHeight: 20, color: '#067647' },
  attentionList: { gap: 8, marginTop: 2 },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: '#F3C6C6',
  },
  attentionDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#B42318' },
  attentionLabel: { flex: 1, fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#7A271A' },
  attentionBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  attentionBadgeText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.primary },
  chartWrap: { width: '100%', height: 260, marginTop: 4 },
});
