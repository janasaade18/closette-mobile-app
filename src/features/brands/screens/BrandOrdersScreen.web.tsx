import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { downloadCsvWeb } from '@/features/brands/analyticsApi';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import { fetchBrand, fetchOwnedProducts } from '@/features/catalog/api';
import type { CatalogProduct } from '@/features/catalog/types';
import {
  brandCanMoveOrder,
  buildOrdersCsv,
  buildWhatsAppOrderUrl,
  countsAsRevenue,
  fetchBrandOrders,
  formatCurrency,
  openWhatsAppChat,
  orderName,
  PAYMENT_LABELS,
  refundAction,
  refundMessage,
  refundOrder,
  updateBrandOrderStatus,
  type OrderWithDetails,
} from '@/features/orders/ordersApi';
import { confirmAsync, notify } from '@/features/portal/dialog';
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

const STATUS_STYLE: Record<ProductOrderStatus, { bg: string; fg: string }> = {
  pending: { bg: '#FEF0C7', fg: '#B54708' },
  confirmed: { bg: '#E0F2FE', fg: '#026AA2' },
  shipped: { bg: '#EDE9FE', fg: '#5925DC' },
  delivered: { bg: '#ECFDF3', fg: '#067647' },
  cancelled: { bg: '#FEE4E2', fg: '#B42318' },
  returned: { bg: '#FEE4E2', fg: '#B42318' },
};

function dateFromForRange(range: DateRange): string | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : 30;
  return new Date(Date.now() - days * 86_400_000).toISOString();
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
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
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Orders</Text>
            <Text style={styles.subtitle}>
              Track customer orders, update fulfillment status, and chat directly on WhatsApp.
            </Text>
          </View>
          <View style={styles.headerActions}>
            {hasActiveFilters ? (
              <Pressable
                accessibilityRole="button"
                onPress={resetFilters}
                style={styles.ghostBtn}>
                <Text style={styles.ghostBtnText}>Reset filters</Text>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              disabled={loading || visible.length === 0}
              onPress={handleExportCsv}
              style={[
                styles.ghostBtn,
                (loading || visible.length === 0) && styles.disabled,
              ]}>
              <Text style={styles.ghostBtnText}>Export CSV</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Matching orders</Text>
            <Text style={styles.summaryValue}>{visible.length}</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>To send</Text>
            <Text style={[styles.summaryValue, pendingCount > 0 && styles.pendingValue]}>
              {pendingCount}
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Units sold</Text>
            <Text style={styles.summaryValue}>{filteredUnits}</Text>
          </View>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryLabel}>Revenue</Text>
            <Text style={styles.summaryValue}>{formatCurrency(filteredRevenue)}</Text>
          </View>
        </View>

        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search by customer name, phone, location, or product"
          placeholderTextColor={Colors.light.textSecondary}
          style={styles.search}
        />

        <View style={styles.filterGroup}>
          <Text style={styles.filterLabel}>Time range</Text>
          <View style={styles.chipRow}>
            {(['7d', '30d', 'all'] as const).map((r) => (
              <Pressable
                key={r}
                onPress={() => setRange(r)}
                style={[styles.chip, range === r && styles.chipActive]}>
                <Text style={[styles.chipText, range === r && styles.chipTextActive]}>
                  {r === 'all' ? 'All time' : `Last ${r}`}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {products.length > 0 ? (
          <View style={styles.filterGroup}>
            <Text style={styles.filterLabel}>Product</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipRow}>
              <Pressable
                onPress={() => setProductId('all')}
                style={[styles.chip, productId === 'all' && styles.chipActive]}>
                <Text style={[styles.chipText, productId === 'all' && styles.chipTextActive]}>
                  All products
                </Text>
              </Pressable>
              {products.map((product) => (
                <Pressable
                  key={product.id}
                  onPress={() => setProductId(product.id)}
                  style={[styles.chip, productId === product.id && styles.chipActive]}>
                  <Text
                    style={[
                      styles.chipText,
                      productId === product.id && styles.chipTextActive,
                    ]}>
                    {product.name}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        ) : null}

        <View style={styles.filterGroup}>
          <Text style={styles.filterLabel}>Status</Text>
          <View style={styles.chipRow}>
            <Pressable
              onPress={() => setStatusFilter('all')}
              style={[styles.chip, statusFilter === 'all' && styles.chipActive]}>
              <Text style={[styles.chipText, statusFilter === 'all' && styles.chipTextActive]}>
                All
              </Text>
            </Pressable>
            {STATUSES.map((status) => (
              <Pressable
                key={status}
                onPress={() => setStatusFilter(status)}
                style={[styles.chip, statusFilter === status && styles.chipActive]}>
                <Text
                  style={[styles.chipText, statusFilter === status && styles.chipTextActive]}>
                  {status[0].toUpperCase() + status.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={Colors.light.primary} />
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No matching orders</Text>
            <Text style={styles.emptyBody}>
              {hasActiveFilters
                ? 'Try clearing or adjusting your filters to see more orders.'
                : 'When shoppers order your products in the app, orders will appear here live with one-tap WhatsApp contact.'}
            </Text>
          </View>
        ) : (
          <View style={styles.list}>
            {visible.map((order) => {
              const pill = STATUS_STYLE[order.status];
              const busy = busyId === order.id;
              const canWhatsApp = Boolean(buildWhatsAppOrderUrl(order));
              return (
                <View key={order.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    {order.productImageUrl ? (
                      <Image source={{ uri: order.productImageUrl }} style={styles.thumb} />
                    ) : (
                      <View style={styles.thumb} />
                    )}
                    <View style={styles.cardInfo}>
                      <View style={styles.titleRow}>
                        <Text style={styles.productName}>{orderName(order)}</Text>
                        <View style={[styles.statusPill, { backgroundColor: pill.bg }]}>
                          <Text style={[styles.statusPillText, { color: pill.fg }]}>
                            {order.status}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.brandMeta}>
                        Qty {order.quantity} × {formatCurrency(order.unitPrice)} ={' '}
                        <Text style={styles.totalStrong}>
                          {formatCurrency(order.totalAmount)}
                        </Text>
                      </Text>
                      <Text style={styles.timeMeta}>
                        {formatDateTime(order.createdAt)} · {PAYMENT_LABELS[order.paymentStatus]}
                      </Text>
                      {order.problemStatus === 'open' ? (
                        <Text style={styles.problem}>Problem reported: {order.problemNote}</Text>
                      ) : null}
                      {order.refundError ? <Text style={styles.problem}>Refund: {order.refundError}</Text> : null}
                    </View>
                    {canWhatsApp ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Chat on WhatsApp with ${order.customerName}`}
                        onPress={() => void openWhatsAppChat(order)}
                        style={styles.whatsappBtn}>
                        <Text style={styles.whatsappBtnText}>Chat on WhatsApp</Text>
                      </Pressable>
                    ) : null}
                  </View>

                  <View style={styles.customerBox}>
                    <Text style={styles.customerHeading}>Customer details</Text>
                    <Text style={styles.customerLine}>
                      <Text style={styles.customerKey}>Full name: </Text>
                      {order.customerName}
                    </Text>
                    <Text style={styles.customerLine}>
                      <Text style={styles.customerKey}>Phone: </Text>
                      {order.customerPhone}
                    </Text>
                    <Text style={styles.customerLine}>
                      <Text style={styles.customerKey}>Location: </Text>
                      {order.customerLocation}
                    </Text>
                    {order.customerEmail ? (
                      <Text style={styles.customerLine}>
                        <Text style={styles.customerKey}>Email: </Text>
                        {order.customerEmail}
                      </Text>
                    ) : null}
                    {order.notes ? (
                      <Text style={styles.customerLine}>
                        <Text style={styles.customerKey}>Notes: </Text>
                        {order.notes}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.actionsRow}>
                    {(order.paymentStatus === 'before_payments'
                      ? [...STEPS, 'cancelled' as const]
                      : STEPS.slice(1)
                    ).map((status) => (
                      <Pressable
                        key={status}
                        disabled={busy || !brandCanMoveOrder(order, status)}
                        onPress={() => void handleStatusChange(order.id, status)}
                        style={[
                          styles.statusBtn,
                          order.status === status && styles.statusBtnCurrent,
                          (busy ||
                            (order.status !== status && !brandCanMoveOrder(order, status))) &&
                            styles.disabled,
                        ]}>
                        <Text
                          style={[
                            styles.statusBtnText,
                            order.status === status && styles.statusBtnTextCurrent,
                          ]}>
                          {status[0].toUpperCase() + status.slice(1)}
                        </Text>
                      </Pressable>
                    ))}
                    {refundAction(order, 'brand') ? (
                      <Pressable
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() => void handleRefund(order, 'cancel')}
                        style={[styles.refundBtn, busy && styles.disabled]}>
                        <Text style={styles.refundBtnText}>{busy ? 'Working…' : 'Cancel and refund'}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  screen: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingVertical: 20, paddingHorizontal: PageGutter, gap: 14, paddingBottom: 60 },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  ghostBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
  },
  ghostBtnText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  summaryCard: {
    flex: 1,
    minWidth: 150,
    padding: 14,
    borderRadius: 18,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 4,
  },
  summaryLabel: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  summaryValue: { fontFamily: Typeface.display, fontSize: 26, color: Colors.light.primary },
  pendingValue: { color: '#B54708' },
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
  filterLabel: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.textSecondary },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  chipActive: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.primary },
  chipTextActive: { fontFamily: Typeface.bodyStrong, color: Colors.light.onPrimary },
  error: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
  center: { paddingVertical: 40, alignItems: 'center' },
  emptyCard: {
    padding: 24,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 6,
  },
  emptyTitle: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  emptyBody: {
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.textSecondary,
    lineHeight: 20,
  },
  list: { gap: 12 },
  card: {
    padding: 16,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  cardTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, alignItems: 'center' },
  thumb: { width: 64, height: 64, borderRadius: 14, backgroundColor: Colors.light.softBlue },
  cardInfo: { flex: 1, minWidth: 200, gap: 4 },
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  productName: { fontFamily: Typeface.bodyStrong, fontSize: 16, color: Colors.light.primary },
  statusPill: { paddingHorizontal: 9, paddingVertical: 2, borderRadius: 10 },
  statusPillText: { fontFamily: Typeface.bodyStrong, fontSize: 11, textTransform: 'capitalize' },
  brandMeta: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  totalStrong: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  problem: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
  refundBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDA29B',
    backgroundColor: '#FEF3F2',
  },
  refundBtnText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#B42318' },
  timeMeta: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  whatsappBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: '#1F8A4C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  whatsappBtnText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#FFFFFF' },
  customerBox: {
    padding: 12,
    borderRadius: 14,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 4,
  },
  customerHeading: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
    color: Colors.light.primary,
    marginBottom: 2,
  },
  customerLine: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.primary },
  customerKey: { fontFamily: Typeface.bodyStrong, color: Colors.light.textSecondary },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  statusBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
  },
  statusBtnCurrent: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  statusBtnText: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.primary },
  statusBtnTextCurrent: { fontFamily: Typeface.bodyStrong, color: Colors.light.onPrimary },
  disabled: { opacity: 0.5 },
});
