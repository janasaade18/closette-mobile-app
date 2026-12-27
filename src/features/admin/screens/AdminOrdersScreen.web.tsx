import { useCallback, useMemo, useState } from 'react';
import { Text } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Chip, ClosetButton } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { authErrorMessage } from '@/features/auth/userProfile';
import { downloadCsvWeb } from '@/features/brands/analyticsApi';
import { fetchActiveBrands } from '@/features/catalog/api';
import type { CatalogBrand } from '@/features/catalog/types';
import {
  adminCanMoveOrder,
  buildOrdersCsv,
  countsAsRevenue,
  fetchAdminOrders,
  formatCurrency,
  markAllOrdersReadByAdmin,
  markOrderReadByAdmin,
  orderName,
  refundAction,
  refundMessage,
  refundOrder,
  updateOrderStatus,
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

export default function AdminOrdersScreen() {
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [brands, setBrands] = useState<CatalogBrand[]>([]);
  const [brandId, setBrandId] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<ProductOrderStatus | 'all'>('all');
  const [range, setRange] = useState<DateRange>('all');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [orderRows, brandRows] = await Promise.all([
        fetchAdminOrders({
          brandId: brandId === 'all' ? null : brandId,
          status: statusFilter,
          from: dateFromForRange(range),
        }),
        fetchActiveBrands(),
      ]);
      setOrders(orderRows);
      setBrands(brandRows);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [brandId, range, statusFilter]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: 'admin-orders-live',
    tables: ['product_orders'],
    onChange: () => void load(),
  });

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((order) => {
      if (unreadOnly && order.isReadByAdmin) return false;
      if (!q) return true;
      return [
        order.customerName,
        order.customerPhone,
        order.customerLocation,
        order.customerEmail ?? '',
        order.productName,
        order.brandName,
        order.notes ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [orders, query, unreadOnly]);

  const hasActiveFilters =
    brandId !== 'all' ||
    statusFilter !== 'all' ||
    range !== 'all' ||
    unreadOnly ||
    query.trim() !== '';

  const resetFilters = () => {
    setBrandId('all');
    setStatusFilter('all');
    setRange('all');
    setUnreadOnly(false);
    setQuery('');
  };

  const unreadCount = useMemo(
    () => orders.filter((order) => !order.isReadByAdmin).length,
    [orders],
  );

  const filteredRevenue = useMemo(
    () =>
      visible
        .filter(countsAsRevenue)
        .reduce((sum, order) => sum + order.totalAmount, 0),
    [visible],
  );

  const handleMarkRead = async (orderId: string) => {
    setBusyId(orderId);
    try {
      await markOrderReadByAdmin(orderId);
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId ? { ...order, isReadByAdmin: true } : order,
        ),
      );
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    try {
      await markAllOrdersReadByAdmin();
      setOrders((prev) => prev.map((order) => ({ ...order, isReadByAdmin: true })));
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setMarkingAll(false);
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

  const handleStatusChange = async (orderId: string, nextStatus: ProductOrderStatus) => {
    setBusyId(orderId);
    try {
      await updateOrderStatus(orderId, nextStatus);
      setOrders((prev) =>
        prev.map((order) =>
          order.id === orderId
            ? { ...order, status: nextStatus, isReadByAdmin: true }
            : order,
        ),
      );
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <PortalPage
      title="Customer orders"
      subtitle="Every order across all brands"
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
            onPress={() => downloadCsvWeb(`closette-admin-orders-${range}.csv`, buildOrdersCsv(visible))}
          />
          {unreadCount > 0 ? (
            <ClosetButton
              label={markingAll ? 'Marking…' : `Mark all read (${unreadCount})`}
              kind="navy"
              compact
              disabled={markingAll}
              onPress={() => void handleMarkAllRead()}
            />
          ) : null}
        </>
      }>
      <Stats
        items={[
          { label: 'Matching orders', value: visible.length },
          {
            label: 'Unread',
            value: unreadCount,
            note: unreadCount > 0 ? 'Waiting to be read' : 'All read',
            tone: unreadCount > 0 ? 'bad' : 'good',
          },
          { label: 'Revenue', value: formatCurrency(filteredRevenue), note: 'After refunds' },
        ]}
      />

      <PortalCard>
        <Line>
          <SearchBox value={query} onChange={setQuery} placeholder="Search by customer, phone, product or brand" />
          <Select label="Time range" options={RANGE_OPTIONS} value={range} onChange={setRange} />
          <Select
            label="Brand"
            options={[{ id: 'all', label: 'All brands' }, ...brands.map((item) => ({ id: item.id, label: item.name }))]}
            value={brandId}
            onChange={setBrandId}
          />
          <Select label="Status" options={STATUS_OPTIONS} value={statusFilter} onChange={setStatusFilter} />
          <Chip label="Unread only" onIvory on={unreadOnly} onPress={() => setUnreadOnly((prev) => !prev)} />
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
                : 'When a shopper buys something in the app, it appears here with their contact and delivery details.'
            }
          />
        ) : (
          <OrdersPanel
            orders={visible}
            showBrand
            busyId={busyId}
            nextStatuses={(order) =>
              (order.paymentStatus === 'before_payments' ? STATUSES : STEPS.slice(1)).filter((status) =>
                adminCanMoveOrder(order, status),
              )
            }
            onMove={(order, status) => void handleStatusChange(order.id, status)}
            refundLabel={(order) => {
              const action = refundAction(order, 'admin');
              if (!action) return null;
              if (order.paymentStatus === 'refund_failed') return 'Try the refund again';
              return action === 'return' ? 'Return and refund' : 'Cancel and refund';
            }}
            onRefund={(order) => void handleRefund(order, refundAction(order, 'admin') ?? 'cancel')}
            onMarkRead={(order) => void handleMarkRead(order.id)}
          />
        )}
      </PortalCard>
    </PortalPage>
  );
}
