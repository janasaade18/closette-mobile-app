import { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { ClosetButton, Icons } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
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
import { ChartColors, DayBars, DayLines } from '@/features/portal/DayCharts.web';
import { BarRow, Column, Columns, Fact, Line, Notice, PortalCard, PortalPage, portalText, Segments, Select, Stats, TextAction } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

const REVENUE_RANGES: { id: AnalyticsRange; label: string }[] = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
];

export default function AdminDashboardScreen() {
  const router = useRouter();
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

  const best = Math.max(1, ...revenueRows.map((row) => row.totalRevenue));

  return (
    <PortalPage
      title="Dashboard"
      subtitle="Platform overview, last 30 days"
      actions={<ClosetButton label="View all orders" kind="quiet" compact onPress={() => router.navigate('/admin/orders')} />}>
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
          <Stats
            items={[
              { label: 'Total users', value: summary.totalUsers },
              { label: 'Active brands', value: summary.activeBrands },
              { label: 'Live products', value: summary.liveProducts },
              { label: 'Paid orders', value: summary.ordersPaid30d, note: 'Last 30 days' },
              { label: 'Try-ons', value: summary.tryOns30d, note: 'Last 30 days' },
            ]}
          />

          <Columns>
            <Column flex={1.8}>
              <PortalCard title="Sign-ups per day">
                <DayBars data={series} bar={{ key: 'signups', name: 'Sign-ups', color: ChartColors.blue }} />
              </PortalCard>
              <PortalCard title="Paid orders and try-ons per day">
                <DayLines
                  data={series}
                  lines={[
                    { key: 'tryOns', name: 'Try-ons', color: ChartColors.blue },
                    { key: 'ordersPaid', name: 'Paid orders', color: ChartColors.brass },
                  ]}
                />
              </PortalCard>
              <PortalCard
                title="Total revenue"
                right={
                  <Line>
                    <Select
                      label="Brand"
                      options={[
                        { id: 'all', label: 'All brands' },
                        ...brands.map((brand) => ({ id: brand.id, label: brand.name })),
                      ]}
                      value={revenueBrandId}
                      onChange={setRevenueBrandId}
                    />
                    <Segments options={REVENUE_RANGES} value={revenueRange} onChange={setRevenueRange} />
                  </Line>
                }>
                <Stats
                  items={[
                    { label: 'Revenue', value: formatCurrency(revenueTotals.revenue) },
                    { label: 'Orders', value: revenueTotals.orders },
                    { label: 'Units sold', value: revenueTotals.units },
                  ]}
                />
                {revenueRows.length === 0 ? (
                  <Text style={portalText.muted}>No orders for this filter yet.</Text>
                ) : (
                  revenueRows.map((row) => (
                    <BarRow
                      key={row.brandId}
                      label={row.brandName}
                      value={`${row.orderCount} ${row.orderCount === 1 ? 'order' : 'orders'}, ${row.unitsSold} units, ${formatCurrency(row.totalRevenue)}`}
                      share={row.totalRevenue / best}
                      onPress={() => setRevenueBrandId(revenueBrandId === row.brandId ? 'all' : row.brandId)}
                    />
                  ))
                )}
              </PortalCard>
            </Column>

            <Column>
              <PortalCard title="Needs attention">
                {attentionItems.length === 0 ? (
                  <Text style={portalText.good}>Everything is handled. Nothing is waiting for you.</Text>
                ) : (
                  <View>
                    {attentionItems.map((item, index) => (
                      <Fact
                        key={item.label}
                        label={item.label}
                        last={index === attentionItems.length - 1}
                        value={<TextAction label={item.badge} onPress={() => router.navigate(item.href)} />}
                      />
                    ))}
                  </View>
                )}
                {tryOn || tryOnUnreachable ? (
                  <Notice
                    title={tryOnOffline ? 'Try-on server is offline' : 'Try-on server is online'}
                    body={
                      !tryOnOffline && tryOn?.avgSecondsPerPiece != null
                        ? `${tryOn.avgSecondsPerPiece} seconds per piece on average`
                        : undefined
                    }
                    icon={tryOnOffline ? undefined : Icons.check}
                  />
                ) : null}
              </PortalCard>
            </Column>
          </Columns>
        </>
      ) : null}
    </PortalPage>
  );
}
