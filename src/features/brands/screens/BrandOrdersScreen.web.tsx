import { useCallback, useMemo, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { ClosetButton } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { downloadCsvWeb } from '@/features/brands/analyticsApi';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import { fetchBrand, fetchOwnedProducts } from '@/features/catalog/api';
import type { CatalogProduct } from '@/features/catalog/types';
import {
  brandCanMoveOrder,
  buildOrdersCsv,
  countsAsRevenue,
  fetchBrandOrders,
  formatCurrency,
  orderName,
  refundAction,
  refundMessage,
  refundOrder,
  updateBrandOrderStatus,
  type OrderWithDetails,
} from '@/features/orders/ordersApi';
import { confirmAsync, notify } from '@/features/portal/dialog';
import { ORDER_STATUS, OrdersPanel } from '@/features/portal/OrdersPanel';
import { Line, PortalCard, PortalIcons, PortalPage, portalText, SearchBox, Select, Stats } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import type { ProductOrderStatus } from '@/lib/database.types';

type DateRange = '7d' | '30d' | 'all';

const STATUSES: ProductOrderStatus[] = [
  'pending',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
];

/** Steps shown as buttons. Cancelling and returning a paid order has its own button. */
const STEPS: ProductOrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered'];

const RANGE_OPTIONS = [
  { id: 'all', label: 'All time' },
  { id: '30d', label: 'Last 30 days' },
  { id: '7d', label: 'Last 7 days' },
] as const;

const STATUS_OPTIONS: { id: ProductOrderStatus | 'all'; label: string }[] = [
  { id: 'all', label: 'All statuses' },
  ...STATUSES.map((id) => ({ id, label: ORDER_STATUS[id].label })),
];

function dateFromForRange(range: DateRange): string | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : 30;
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

export default function BrandOrdersScreen() {
  const { brandId, brandActive } = useAuth();
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [productId, setProductId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<ProductOrderStatus | 'all'>('all');
  const [range, setRange] = useState<DateRange>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!brandId) return;
    setError(null);
    try {
      const [orderRows, brand] = await Promise.all([
        fetchBrandOrders(brandId, {
          productId: productId === 'all' ? null : productId,
          status: statusFilter,
          from: dateFromForRange(range),
        }),
        fetchBrand(brandId),
      ]);
      setOrders(orderRows);
      if (brand) {
        setProducts(await fetchOwnedProducts(brandId, brand.name));
      }
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [brandId, productId, range, statusFilter]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: `brand-orders-live-${brandId ?? 'none'}`,
    tables: ['product_orders'],
    onChange: () => void load(),
    enabled: Boolean(brandId),
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((order) =>
      [
        order.customerName,
        order.customerPhone,
        order.customerLocation,
        order.customerEmail ?? '',
        order.productName,
        order.notes ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [orders, query]);

  const pendingCount = useMemo(
    () => visible.filter((order) => brandCanMoveOrder(order, 'shipped')).length,
    [visible],
  );

  const filteredUnits = useMemo(
    () =>
      visible
        .filter(countsAsRevenue)
        .reduce((sum, order) => sum + order.quantity, 0),
    [visible],
  );

  const filteredRevenue = useMemo(
    () =>
      visible
        .filter(countsAsRevenue)
        .reduce((sum, order) => sum + order.totalAmount, 0),
    [visible],
  );

  const hasActiveFilters =
    productId !== 'all' || statusFilter !== 'all' || range !== 'all' || query.trim() !== '';

  const resetFilters = () => {
    setProductId('all');
    setStatusFilter('all');
    setRange('all');
    setQuery('');
  };

  const handleStatusChange = async (orderId: string, nextStatus: ProductOrderStatus) => {
    setBusyId(orderId);
    setError(null);
    try {
      await updateBrandOrderStatus(orderId, nextStatus);
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId ? { ...order, status: nextStatus } : order,
        ),
      );
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleRefund = async (order: OrderWithDetails, action: 'cancel' | 'return') => {
    const ok = await confirmAsync(
      action === 'return' ? 'Return this order?' : 'Cancel this order?',
      `${order.customerName} gets ${formatCurrency(order.totalAmount)} back for ${order.quantity} × ${orderName(order)}. This can’t be undone.`,
      action === 'return' ? 'Return and refund' : 'Cancel and refund',
      true,
    );
    if (!ok) return;
    setBusyId(order.id);
    setError(null);
    try {
      notify('Refund', refundMessage(await refundOrder(order.id)));
      await load();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    downloadCsvWeb(`closette-brand-orders-${range}.csv`, buildOrdersCsv(visible));
  };

  if (!brandActive) return <InactiveBrandNotice />;

  return (
    <PortalPage
      title="Orders"
      subtitle="Track orders, update their status and talk to customers on WhatsApp."
      actions={
        <>
          {hasActiveFilters ? (
            <ClosetButton label="Reset filters" kind="quiet" compact onPress={resetFilters} />
          ) : null}
          <ClosetButton
            label="Export CSV"
            kind="quiet"
            compact
            icon={PortalIcons.download}
            disabled={loading || visible.length === 0}
            onPress={handleExportCsv}
          />
        </>
      }>
      <Stats
        items={[
          { label: 'Matching orders', value: visible.length },
          {
            label: 'To send',
            value: pendingCount,
            note: pendingCount > 0 ? 'Waiting to be shipped' : 'Nothing is waiting',
            tone: pendingCount > 0 ? 'bad' : 'good',
          },
          { label: 'Units sold', value: filteredUnits },
          { label: 'Revenue', value: formatCurrency(filteredRevenue), note: 'After refunds' },
        ]}
      />

      <PortalCard>
        <Line>
          <SearchBox value={query} onChange={setQuery} placeholder="Search by customer, phone, location or product" />
          <Select label="Time range" options={RANGE_OPTIONS} value={range} onChange={setRange} />
          <Select
            label="Product"
            options={[{ id: 'all', label: 'All products' }, ...products.map((item) => ({ id: item.id, label: item.name }))]}
            value={productId}
            onChange={setProductId}
          />
          <Select label="Status" options={STATUS_OPTIONS} value={statusFilter} onChange={setStatusFilter} />
        </Line>

        {error ? <Text style={portalText.error}>{error}</Text> : null}

        {loading ? (
          <StatusBlock title="Loading orders" />
        ) : visible.length === 0 ? (
          <StatusBlock
            title={hasActiveFilters ? 'No matching orders' : 'No orders yet'}
            body={
              hasActiveFilters
                ? 'Change or reset the filters to see more orders.'
                : 'When shoppers buy your products in the app, their orders appear here right away.'
            }
          />
        ) : (
          <OrdersPanel
            orders={visible}
            busyId={busyId}
            nextStatuses={(order) =>
              (order.paymentStatus === 'before_payments' ? [...STEPS, 'cancelled' as const] : STEPS.slice(1)).filter(
                (status) => brandCanMoveOrder(order, status),
              )
            }
            onMove={(order, status) => void handleStatusChange(order.id, status)}
            refundLabel={(order) => (refundAction(order, 'brand') ? 'Cancel and refund' : null)}
            onRefund={(order) => void handleRefund(order, 'cancel')}
          />
        )}
      </PortalCard>
    </PortalPage>
  );
}
