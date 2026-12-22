import { useCallback, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import {
  buildAnalyticsCsv,
  downloadCsvWeb,
  fetchBrandProductStats,
  formatCtr,
  summarizeProductStats,
  type AnalyticsRange,
  type ProductStatRow,
} from '@/features/brands/analyticsApi';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import { usePortalLayout } from '@/features/portal/useLayout';

const RANGES: { id: AnalyticsRange; label: string }[] = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
];

export default function BrandAnalyticsScreen() {
  const router = useRouter();
  const { brandId, brandActive } = useAuth();
  const { isWide } = usePortalLayout();
  const [range, setRange] = useState<AnalyticsRange>('30d');
  const [rows, setRows] = useState<ProductStatRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!brandId) return;
    setLoading(true);
    try {
      setError(null);
      setRows(await fetchBrandProductStats(brandId, range));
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

  const summary = useMemo(() => summarizeProductStats(rows), [rows]);

  const handleExport = () => {
    const csv = buildAnalyticsCsv(rows);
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
          <Pressable
            accessibilityRole="button"
            disabled={loading || rows.length === 0}
            onPress={handleExport}
            style={[styles.exportButton, (loading || rows.length === 0) && styles.exportDisabled]}>
            <Text style={styles.exportText}>Export CSV</Text>
          </Pressable>
        </View>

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
              <MiniMetric label="Views" value={String(summary.views)} />
              <MiniMetric label="Buy clicks" value={String(summary.buyClicks)} />
              <MiniMetric label="CTR" value={formatCtr(summary.buyClicks, summary.views)} />
              <MiniMetric label="Try-ons" value={String(summary.tryOns)} />
              <MiniMetric label="Muse suggestions" value={String(summary.museSuggestions)} />
            </View>

            {rows.length === 0 ? (
              <StatusBlock
                title="No products yet"
                body="Add products in Catalog to start tracking views, Buy clicks, try-ons, and Muse suggestions."
              />
            ) : isWide ? (
              <View style={styles.table}>
                <View style={styles.tableHeader}>
                  <Text style={[styles.th, styles.colProduct]}>Product</Text>
                  <Text style={[styles.th, styles.colNum]}>Views</Text>
                  <Text style={[styles.th, styles.colNum]}>Buy clicks</Text>
                  <Text style={[styles.th, styles.colNum]}>CTR</Text>
                  <Text style={[styles.th, styles.colNum]}>Try-ons</Text>
                  <Text style={[styles.th, styles.colNum]}>Muse</Text>
                </View>
                {rows.map((row) => (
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
                        </Text>
                      </View>
                    </View>
                    <Text style={[styles.td, styles.colNum]}>{row.views}</Text>
                    <Text style={[styles.tdStrong, styles.colNum]}>{row.buyClicks}</Text>
                    <Text style={[styles.td, styles.colNum]}>
                      {formatCtr(row.buyClicks, row.views)}
                    </Text>
                    <Text style={[styles.td, styles.colNum]}>{row.tryOns}</Text>
                    <Text style={[styles.td, styles.colNum]}>{row.museSuggestions}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <View style={styles.cards}>
                {rows.map((row) => (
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
                        </Text>
                      </View>
                    </View>
                    <View style={styles.cardMetrics}>
                      <MiniMetric label="Views" value={String(row.views)} />
                      <MiniMetric label="Buy" value={String(row.buyClicks)} />
                      <MiniMetric label="CTR" value={formatCtr(row.buyClicks, row.views)} />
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
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 18, paddingBottom: 48, gap: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, marginTop: 2 },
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
  summaryStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    padding: 16,
    borderRadius: 22,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  miniMetric: { minWidth: 92, flex: 1, gap: 2 },
  miniLabel: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  miniValue: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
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
  td: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.primary },
  tdStrong: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  colProduct: { flex: 2.6, paddingRight: 12 },
  colNum: { flex: 0.9, textAlign: 'right' },
  productCell: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  thumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: Colors.light.softBlue,
  },
  productCopy: { flex: 1, gap: 2 },
  productName: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  productMeta: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  cards: { gap: 12 },
  card: {
    borderRadius: 22,
    padding: 16,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  cardMetrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
