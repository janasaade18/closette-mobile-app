import { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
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
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import {
  analyticsDateWindow,
  fetchBrandDailySeries,
  fetchBrandProductStats,
  formatCtr,
  summarizeProductStats,
  type AnalyticsRange,
  type DailyEventPoint,
  type ProductStatRow,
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

export default function BrandDashboardScreen() {
  const router = useRouter();
  const { brandId, brandActive } = useAuth();
  const { isWide } = usePortalLayout();
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const [rows, setRows] = useState<ProductStatRow[]>([]);
  const [series, setSeries] = useState<DailyEventPoint[]>([]);
  const [revenue, setRevenue] = useState<BrandRevenueSummary>({
    orderCount: 0,
    unitsSold: 0,
    totalRevenue: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!brandId) return;
    try {
      setError(null);
      const win = analyticsDateWindow(range);
      const seriesWin = analyticsDateWindow(range === '7d' ? '7d' : '30d');
      const [stats, daily, rev] = await Promise.all([
        fetchBrandProductStats(brandId, range, win),
        fetchBrandDailySeries(brandId, seriesWin.from!, seriesWin.to),
        fetchBrandRevenueSummary(brandId, { from: win.from, to: win.to }),
      ]);
      setRows(stats);
      setSeries(daily);
      setRevenue(rev);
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
    channel: `brand-dashboard-${brandId ?? 'none'}`,
    tables: ['product_events', 'brand_products', 'product_orders'],
    onChange: () => void load(),
    enabled: Boolean(brandId),
  });

  const summary = useMemo(() => summarizeProductStats(rows), [rows]);

  const topFive = useMemo(() => {
    return [...rows]
      .sort((a, b) => {
        if (b.buyClicks !== a.buyClicks) return b.buyClicks - a.buyClicks;
        if (b.views !== a.views) return b.views - a.views;
        return a.productName.localeCompare(b.productName);
      })
      .slice(0, 5);
  }, [rows]);

  if (!brandActive) return <InactiveBrandNotice />;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Dashboard</Text>
            <Text style={styles.subtitle}>
              {RANGES.find((r) => r.id === range)?.label ?? 'Last 30 days'}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.navigate('/brand/analytics')}
            style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Full analytics</Text>
          </Pressable>
        </View>

        <View style={styles.ranges}>
          {RANGES.map((item) => {
            const active = range === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => setRange(item.id)}
                style={[styles.rangeChip, active && styles.rangeChipActive]}>
                <Text style={[styles.rangeChipText, active && styles.rangeChipTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {loading ? <StatusBlock title="Loading dashboard" /> : null}
        {!loading && error ? (
          <StatusBlock
            title="Could not load dashboard"
            body={error}
            actionLabel="Try again"
            onAction={() => void load()}
          />
        ) : null}

        {!loading && !error ? (
          <>
            <View style={[styles.tiles, isWide && styles.tilesWide]}>
              <SummaryTile label="Total revenue" value={formatCurrency(revenue.totalRevenue)} />
              <SummaryTile label="Orders" value={revenue.orderCount} />
              <SummaryTile label="Products live" value={summary.productsLive} />
              <SummaryTile label="Views" value={summary.views} />
              <SummaryTile label="Buy clicks" value={summary.buyClicks} />
              <SummaryTile label="Try-ons" value={summary.tryOns} />
            </View>

            {!summary.hasActivity ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyTitle}>
                  No activity yet. Featured products get seen first.
                </Text>
                <Text style={styles.emptyBody}>
                  Once shoppers view, try on, or tap Buy on your pieces, daily trends and top performers appear here.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.navigate('/brand/catalog')}
                  style={styles.primaryButton}>
                  <Text style={styles.primaryButtonText}>Go to catalog</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>Views & Buy clicks per day</Text>
                  <Text style={styles.panelMeta}>Daily totals over the last 30 days</Text>
                  <View style={styles.chartWrap}>
                    <ResponsiveContainer width="100%" height={280}>
                      <LineChart
                        data={series}
                        margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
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
                          dataKey="views"
                          name="Views"
                          stroke={Colors.light.primary}
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 5 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="buyClicks"
                          name="Buy clicks"
                          stroke="#C87941"
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </View>
                </View>

                <View style={styles.panel}>
                  <Text style={styles.panelTitle}>Top 5 products by Buy clicks</Text>
                  <View style={styles.topList}>
                    {topFive.map((item, idx) => (
                      <Pressable
                        key={item.productId}
                        accessibilityRole="link"
                        onPress={() =>
                          router.push({
                            pathname: '/brand/product/[productId]',
                            params: { productId: item.productId },
                          })
                        }
                        style={styles.topRow}>
                        <Text style={styles.rank}>{idx + 1}</Text>
                        {item.imageUrl ? (
                          <Image source={{ uri: item.imageUrl }} style={styles.thumb} />
                        ) : (
                          <View style={styles.thumb} />
                        )}
                        <View style={styles.topCopy}>
                          <Text style={styles.topName} numberOfLines={1}>
                            {item.productName}
                          </Text>
                          <Text style={styles.topMeta} numberOfLines={1}>
                            {item.views} views · {formatCtr(item.buyClicks, item.views)} CTR · {item.tryOns} try-ons
                          </Text>
                        </View>
                        <View style={styles.topMetric}>
                          <Text style={styles.topCount}>{item.buyClicks}</Text>
                          <Text style={styles.topCountLabel}>Buy clicks</Text>
                        </View>
                      </Pressable>
                    ))}
                  </View>
                </View>
              </>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryTile({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>
        {typeof value === 'number' ? value.toLocaleString() : value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 48, gap: 18 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, marginTop: 2 },
  secondaryButton: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tilesWide: { flexWrap: 'nowrap' },
  tile: {
    flex: 1,
    minWidth: 140,
    borderRadius: 22,
    padding: 18,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 6,
  },
  tileLabel: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  tileValue: { fontFamily: Typeface.display, fontSize: 30, color: Colors.light.primary },
  emptyCard: {
    borderRadius: 24,
    padding: 28,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'flex-start',
    gap: 10,
  },
  emptyTitle: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.primary },
  emptyBody: {
    fontFamily: Typeface.body,
    fontSize: 15,
    lineHeight: 22,
    color: Colors.light.textSecondary,
    maxWidth: 520,
  },
  primaryButton: {
    marginTop: 6,
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.onPrimary },
  panel: {
    borderRadius: 24,
    padding: 20,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 10,
  },
  panelTitle: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  panelMeta: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  chartWrap: { width: '100%', height: 280, marginTop: 4 },
  topList: { gap: 10, marginTop: 4 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 16,
    backgroundColor: Colors.light.canvas,
  },
  rank: {
    width: 24,
    textAlign: 'center',
    fontFamily: Typeface.display,
    fontSize: 16,
    color: Colors.light.textSecondary,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: Colors.light.softBlue,
  },
  topCopy: { flex: 1, gap: 2 },
  topName: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  topMeta: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  topMetric: { alignItems: 'flex-end' },
  topCount: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  topCountLabel: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  ranges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rangeChip: {
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  rangeChipActive: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  rangeChipText: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.primary },
  rangeChipTextActive: { fontFamily: Typeface.bodyStrong, color: Colors.light.onPrimary },
});
