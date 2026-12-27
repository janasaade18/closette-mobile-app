import { useCallback, useMemo, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';

import { ClosetButton } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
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
import { BarRow, Column, Columns, DataTable, Line, PortalCard, PortalIcons, PortalPage, portalText, SearchBox, Segments, Select, Stats, TwoLines, type TableColumn } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

const RANGES: { id: AnalyticsRange; label: string }[] = [
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'all', label: 'All time' },
];

type StatusFilter = 'all' | 'featured' | 'active' | 'hidden' | 'active_events';
type SortBy = 'views' | 'cartAdds' | 'ordersPaid' | 'conversion' | 'tryOns' | 'museSuggestions' | 'name';

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All statuses' },
  { id: 'featured', label: 'Featured' },
  { id: 'active', label: 'Live' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'active_events', label: 'Has activity' },
];

const SORT_OPTIONS: { id: SortBy; label: string }[] = [
  { id: 'views', label: 'Most views' },
  { id: 'cartAdds', label: 'Most added to cart' },
  { id: 'ordersPaid', label: 'Most paid orders' },
  { id: 'conversion', label: 'Best conversion' },
  { id: 'tryOns', label: 'Most try-ons' },
  { id: 'museSuggestions', label: 'Most Muse suggestions' },
  { id: 'name', label: 'Name, A to Z' },
];

export default function BrandAnalyticsScreen() {
  const router = useRouter();
  const { brandId, brandActive } = useAuth();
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

  const mostOrders = Math.max(1, ...sources.map((item) => item.orders));
  const columns: TableColumn<ProductStatRow>[] = [
    {
      key: 'product',
      title: 'Product',
      flex: 1,
      render: (row) => (
        <TwoLines
          title={row.productName}
          detail={[row.category ?? 'No category', row.isActive ? 'Live' : 'Hidden', row.isFeatured ? 'Featured' : null]
            .filter(Boolean)
            .join(', ')}
          imageUrl={row.imageUrl}
        />
      ),
    },
    { key: 'views', title: 'Views', width: 56, render: (row) => row.views },
    { key: 'cart', title: 'In cart', width: 56, render: (row) => row.cartAdds },
    { key: 'placed', title: 'Placed', width: 56, render: (row) => row.ordersPlaced },
    { key: 'paid', title: 'Paid', width: 48, render: (row) => <Text style={portalText.strong}>{row.ordersPaid}</Text> },
    { key: 'tryons', title: 'Try-ons', width: 56, render: (row) => row.tryOns },
    { key: 'muse', title: 'Muse', width: 52, render: (row) => row.museSuggestions },
    { key: 'conversion', title: 'Conversion', width: 72, render: (row) => formatConversion(row.ordersPaid, row.views) },
  ];

  return (
    <PortalPage
      title="Analytics"
      subtitle="How each product performs in the app"
      actions={
        <>
          <Segments options={RANGES} value={range} onChange={setRange} />
          {hasProductFilters ? (
            <ClosetButton label="Reset filters" kind="quiet" compact onPress={resetFilters} />
          ) : null}
          <ClosetButton
            label="Export CSV"
            kind="quiet"
            compact
            icon={PortalIcons.download}
            disabled={loading || filteredRows.length === 0}
            onPress={handleExport}
          />
        </>
      }>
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
          <Stats
            items={[
              { label: 'Total revenue', value: formatCurrency(revenue.totalRevenue), note: `${revenue.orderCount} orders` },
              {
                label: 'Conversion',
                value: formatConversion(summary.ordersPaid, summary.views),
                note: 'Paid orders out of views',
              },
              { label: 'Try-ons', value: summary.tryOns, note: 'On customers’ own photos' },
              { label: 'Muse suggestions', value: summary.museSuggestions, note: 'Shown in a Muse look' },
            ]}
          />
          <Stats
            items={[
              { label: 'Matching products', value: filteredRows.length },
              { label: 'Views', value: summary.views },
              { label: 'Added to cart', value: summary.cartAdds },
              { label: 'Orders placed', value: summary.ordersPlaced },
              { label: 'Paid', value: summary.ordersPaid },
            ]}
          />

          <Columns>
            <Column flex={2.5}>
              <PortalCard>
                <Line>
                  <SearchBox value={query} onChange={setQuery} placeholder="Search by name or category" />
                  <Select
                    label="Product"
                    options={[
                      { id: 'all', label: `All products (${rows.length})` },
                      ...rows.map((item) => ({ id: item.productId, label: item.productName })),
                    ]}
                    value={productFilter}
                    onChange={setProductFilter}
                  />
                  <Select
                    label="Category"
                    options={[{ id: 'all', label: 'All categories' }, ...categories.map((id) => ({ id, label: id }))]}
                    value={categoryFilter}
                    onChange={setCategoryFilter}
                  />
                  <Select label="Status" options={STATUS_FILTERS} value={statusFilter} onChange={setStatusFilter} />
                  <Select label="Sort by" options={SORT_OPTIONS} value={sortBy} onChange={setSortBy} />
                </Line>
                {filteredRows.length === 0 ? (
                  <StatusBlock
                    title={rows.length === 0 ? 'No products yet' : 'No matching products'}
                    body={
                      rows.length === 0
                        ? 'Add products in Catalog to start tracking views, orders, try-ons and Muse suggestions.'
                        : 'Change or reset the filters to see more products.'
                    }
                  />
                ) : (
                  <DataTable
                    columns={columns}
                    rows={filteredRows}
                    keyOf={(row) => row.productId}
                    onOpen={(row) =>
                      router.push({ pathname: '/brand/product/[productId]', params: { productId: row.productId } })
                    }
                  />
                )}
              </PortalCard>
            </Column>
            {sources.length > 0 ? (
              <Column>
                <PortalCard title="Where paid orders came from">
                  {sources.map((item) => (
                    <BarRow
                      key={item.source}
                      label={item.source}
                      value={`${item.orders} ${item.orders === 1 ? 'order' : 'orders'}, ${formatCurrency(item.sales)}`}
                      share={item.orders / mostOrders}
                    />
                  ))}
                </PortalCard>
              </Column>
            ) : null}
          </Columns>
        </>
      ) : null}
    </PortalPage>
  );
}
