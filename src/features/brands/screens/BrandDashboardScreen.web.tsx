import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

import { ClosetButton } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import {
  analyticsDateWindow,
  fetchBrandDailySeries,
  fetchBrandProductStats,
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
import { ChartColors, DayBars, DayLines } from '@/features/portal/DayCharts.web';
import { BarRow, Column, Columns, PortalCard, PortalPage, Segments, Stats } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

const RANGES: { id: AnalyticsRange; label: string }[] = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
];

export default function BrandDashboardScreen() {
  const router = useRouter();
  const { brandId, brandActive, profile } = useAuth();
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
        if (b.ordersPaid !== a.ordersPaid) return b.ordersPaid - a.ordersPaid;
        if (b.views !== a.views) return b.views - a.views;
        return a.productName.localeCompare(b.productName);
      })
      .slice(0, 5);
  }, [rows]);

  if (!brandActive) return <InactiveBrandNotice />;

  const best = Math.max(1, ...topFive.map((item) => item.ordersPaid));

  return (
    <PortalPage
      title="Dashboard"
      subtitle={[profile?.display_name, RANGES.find((item) => item.id === range)?.label.toLowerCase()]
        .filter(Boolean)
        .join(', ')}
      actions={
        <>
          <Segments options={RANGES} value={range} onChange={setRange} />
          <ClosetButton label="Full analytics" kind="quiet" compact onPress={() => router.navigate('/brand/analytics')} />
        </>
      }>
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
          <Stats
            items={[
              { label: 'Total revenue', value: formatCurrency(revenue.totalRevenue) },
              { label: 'Orders', value: revenue.orderCount },
              { label: 'Products live', value: summary.productsLive },
              { label: 'Views', value: summary.views },
              { label: 'Added to cart', value: summary.cartAdds, note: ofViews(summary.cartAdds, summary.views) },
              { label: 'Try-ons', value: summary.tryOns, note: ofViews(summary.tryOns, summary.views) },
            ]}
          />

          {!summary.hasActivity ? (
            <PortalCard>
              <StatusBlock
                title="No activity yet. Featured products get seen first."
                body="Once shoppers view, try on or buy your pieces, daily trends and top performers appear here."
                actionLabel="Go to catalog"
                onAction={() => router.navigate('/brand/catalog')}
              />
            </PortalCard>
          ) : (
            <Columns>
              <Column flex={1.8}>
                <PortalCard title="Views per day" meta={range === '7d' ? 'Last 7 days' : 'Last 30 days'}>
                  <DayLines data={series} lines={[{ key: 'views', name: 'Views', color: ChartColors.blue }]} />
                </PortalCard>
                <PortalCard title="Paid orders per day">
                  <DayBars data={series} bar={{ key: 'ordersPaid', name: 'Paid orders', color: ChartColors.brass }} />
                </PortalCard>
              </Column>
              <Column>
                <PortalCard title="Top 5 products by paid orders">
                  {topFive.map((item) => (
                    <BarRow
                      key={item.productId}
                      label={item.productName}
                      value={String(item.ordersPaid)}
                      share={item.ordersPaid / best}
                      imageUrl={item.imageUrl}
                      onPress={() =>
                        router.push({
                          pathname: '/brand/product/[productId]',
                          params: { productId: item.productId },
                        })
                      }
                    />
                  ))}
                </PortalCard>
              </Column>
            </Columns>
          )}
        </>
      ) : null}
    </PortalPage>
  );
}

function ofViews(count: number, views: number): string | undefined {
  return views > 0 ? `${Math.round((count / views) * 100)}% of views` : undefined;
}
