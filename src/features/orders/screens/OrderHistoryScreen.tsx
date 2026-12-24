import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { authErrorMessage } from '@/features/auth/userProfile';
import { ReceiptSheet } from '@/features/orders/components/ReceiptSheet';
import {
  cancelMyOrder,
  fetchMyOrders,
  fetchMyPayments,
  formatCurrency,
  orderName,
  refundAction,
  refundMessage,
  refundOrder,
  reportOrderProblem,
  type OrderWithDetails,
} from '@/features/orders/ordersApi';
import { buildReceipt, type Payment, type Receipt } from '@/features/orders/receipt';
import { confirmAsync, notify } from '@/features/portal/dialog';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import type { PaymentStatus, ProductOrderStatus } from '@/lib/database.types';

const STATUS_FILTERS: (ProductOrderStatus | 'all')[] = [
  'all',
  'pending',
  'confirmed',
  'shipped',
  'delivered',
  'cancelled',
  'returned',
];

const STEPS: ProductOrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered'];

const STATUS_STYLE: Record<ProductOrderStatus, { bg: string; fg: string; label: string }> = {
  pending: { bg: '#FEF0C7', fg: '#B54708', label: 'Pending' },
  confirmed: { bg: '#E0F2FE', fg: '#026AA2', label: 'Confirmed' },
  shipped: { bg: '#EDE9FE', fg: '#5925DC', label: 'Shipped' },
  delivered: { bg: '#ECFDF3', fg: '#067647', label: 'Delivered' },
  cancelled: { bg: '#FEE4E2', fg: '#B42318', label: 'Cancelled' },
  returned: { bg: '#FEE4E2', fg: '#B42318', label: 'Returned' },
};

const PAYMENT_TEXT: Partial<Record<PaymentStatus, string>> = {
  paid: 'Paid',
  refunding: 'Refund on its way',
  refund_failed: 'Refund delayed. Closette is looking into it.',
  refunded: 'Refunded',
};

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export default function OrderHistoryScreen() {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderWithDetails[]>([]);
  const [statusFilter, setStatusFilter] = useState<ProductOrderStatus | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [payments, setPayments] = useState<Payment[]>([]);
  const [receiptId, setReceiptId] = useState<string | null>(null);
  const [reporting, setReporting] = useState<{ id: string; note: string; busy: boolean } | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [rows, paid] = await Promise.all([
        fetchMyOrders(),
        // Order history works without receipts.
        fetchMyPayments().catch(() => [] as Payment[]),
      ]);
      setOrders(rows);
      setPayments(paid);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  const handleCancelOrder = async (order: OrderWithDetails) => {
    const paid = refundAction(order, 'shopper') === 'cancel';
    const ok = await confirmAsync(
      'Cancel order?',
      paid
        ? `Cancel ${order.quantity} × ${orderName(order)}? You’ll get ${formatCurrency(order.totalAmount)} back. Other items you paid for stay ordered.`
        : `Cancel your order for ${order.quantity} × ${orderName(order)}?`,
      'Cancel order',
    );
    if (!ok) return;
    setCancellingId(order.id);
    setError(null);
    try {
      if (paid) notify('Order cancelled', refundMessage(await refundOrder(order.id)));
      else await cancelMyOrder(order.id);
      await load();
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setCancellingId(null);
    }
  };

  const sendReport = async () => {
    if (!reporting) return;
    setReporting({ ...reporting, busy: true });
    setError(null);
    try {
      await reportOrderProblem(reporting.id, reporting.note);
      setReporting(null);
      notify('Thank you', 'Closette will look into it. The brand isn’t paid until it’s sorted out.');
      await load();
    } catch (err) {
      setError(authErrorMessage(err));
      setReporting((prev) => (prev ? { ...prev, busy: false } : prev));
    }
  };

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: 'my-orders-live',
    tables: ['product_orders'],
    onChange: () => void load(),
  });

  const receipts = useMemo(() => {
    const byPayment = new Map<string, Receipt>();
    for (const payment of payments) {
      const receipt = buildReceipt(payment, orders);
      if (receipt) byPayment.set(payment.id, receipt);
    }
    return byPayment;
  }, [payments, orders]);
  const openReceipt = receiptId ? receipts.get(receiptId) : undefined;

  const visible = useMemo(() => {
    if (statusFilter === 'all') return orders;
    return orders.filter((order) => order.status === statusFilter);
  }, [orders, statusFilter]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => router.back()}
          style={styles.back}>
          <SymbolView
            name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
            tintColor={Colors.light.primary}
            size={20}
          />
          <Text style={styles.backText}>Back</Text>
        </Pressable>

        <View>
          <Text style={styles.title}>Order history</Text>
          <Text style={styles.subtitle}>
            Track every order from confirmed to delivered.
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}>
          {STATUS_FILTERS.map((status) => {
            const active = statusFilter === status;
            return (
              <Pressable
                key={status}
                onPress={() => setStatusFilter(status)}
                style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {status === 'all' ? `All (${orders.length})` : STATUS_STYLE[status].label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={Colors.light.primary} />
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>
              {orders.length === 0 ? 'No orders yet' : 'No orders with this status'}
            </Text>
            <Text style={styles.emptyBody}>
              {orders.length === 0
                ? 'When you add products to your cart and check out, your orders and live status updates will appear here.'
                : 'Try selecting All to view your full order history.'}
            </Text>
            {orders.length === 0 ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => router.replace('/shop')}
                style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Start shopping</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <View style={styles.list}>
            {visible.map((order) => {
              const pill = STATUS_STYLE[order.status];
              const stepIdx = STEPS.indexOf(order.status);
              return (
                <View key={order.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    {order.productImageUrl ? (
                      <Image
                        source={{ uri: order.productImageUrl }}
                        style={styles.thumb}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={styles.thumb} />
                    )}
                    <View style={styles.cardCopy}>
                      <View style={styles.titleRow}>
                        <Text style={styles.productName} numberOfLines={1}>
                          {orderName(order)}
                        </Text>
                        <View style={[styles.statusPill, { backgroundColor: pill.bg }]}>
                          <Text style={[styles.statusPillText, { color: pill.fg }]}>
                            {pill.label}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.brandMeta}>
                        {order.brandName} · Qty {order.quantity} ·{' '}
                        <Text style={styles.totalStrong}>
                          {formatCurrency(order.totalAmount)}
                        </Text>
                      </Text>
                      <Text style={styles.dateMeta}>
                        Ordered {formatDate(order.createdAt)}
                        {PAYMENT_TEXT[order.paymentStatus] ? ` · ${PAYMENT_TEXT[order.paymentStatus]}` : ''}
                      </Text>
                    </View>
                  </View>

                  {stepIdx >= 0 ? (
                    <View style={styles.stepper}>
                      {STEPS.map((step, idx) => {
                        const reached = stepIdx >= idx;
                        return (
                          <View key={step} style={styles.stepItem}>
                            <View style={[styles.stepDot, reached && styles.stepDotActive]} />
                            <Text style={[styles.stepLabel, reached && styles.stepLabelActive]}>
                              {STATUS_STYLE[step].label}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ) : null}

                  <View style={styles.detailBox}>
                    <Text style={styles.detailText}>
                      Delivering to {order.customerLocation} · {order.customerPhone}
                    </Text>
                    {order.notes ? (
                      <Text style={styles.detailNotes}>Note: {order.notes}</Text>
                    ) : null}
                  </View>

                  {order.problemStatus ? (
                    <Text style={styles.problem}>
                      {order.problemStatus === 'open'
                        ? `You reported: “${order.problemNote ?? ''}” Closette is looking into it.`
                        : 'The problem you reported is resolved.'}
                    </Text>
                  ) : null}

                  {order.checkoutId && receipts.has(order.checkoutId) ? (
                    <Pressable accessibilityRole="button" onPress={() => setReceiptId(order.checkoutId)}>
                      <Text style={styles.link}>View receipt</Text>
                    </Pressable>
                  ) : null}

                  {reporting?.id === order.id ? (
                    <View style={styles.reportBox}>
                      <TextInput
                        value={reporting.note}
                        onChangeText={(note) => setReporting({ ...reporting, note })}
                        placeholder="What’s wrong with your order?"
                        placeholderTextColor={Colors.light.textSecondary}
                        multiline
                        maxLength={500}
                        style={styles.reportInput}
                      />
                      <View style={styles.reportActions}>
                        <Pressable
                          accessibilityRole="button"
                          disabled={reporting.busy}
                          onPress={() => void sendReport()}
                          style={[styles.reportSend, reporting.busy && styles.cancelBtnDisabled]}>
                          <Text style={styles.reportSendText}>{reporting.busy ? 'Sending…' : 'Send'}</Text>
                        </Pressable>
                        <Pressable accessibilityRole="button" onPress={() => setReporting(null)} style={styles.reportClose}>
                          <Text style={styles.link}>Close</Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : order.status === 'delivered' && order.paymentStatus === 'paid' && order.problemStatus !== 'open' ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setReporting({ id: order.id, note: '', busy: false })}>
                      <Text style={styles.link}>Report a problem</Text>
                    </Pressable>
                  ) : null}

                  {refundAction(order, 'shopper') ||
                  (order.paymentStatus === 'before_payments' && order.status === 'pending') ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={cancellingId === order.id}
                      onPress={() => void handleCancelOrder(order)}
                      style={[
                        styles.cancelBtn,
                        cancellingId === order.id && styles.cancelBtnDisabled,
                      ]}>
                      <Text style={styles.cancelBtnText}>
                        {cancellingId === order.id ? 'Cancelling…' : 'Cancel order'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
      {openReceipt ? <ReceiptSheet receipt={openReceipt} onClose={() => setReceiptId(null)} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingHorizontal: PageGutter, paddingTop: 12, paddingBottom: 48, gap: 14 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  subtitle: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, marginTop: 2 },
  chipRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  chip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  chipTextActive: { color: Colors.light.onPrimary },
  error: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
  center: { paddingVertical: 40, alignItems: 'center' },
  emptyCard: {
    padding: 24,
    borderRadius: 24,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 10,
  },
  emptyTitle: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  emptyBody: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, lineHeight: 20 },
  primaryBtn: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
    marginTop: 4,
  },
  primaryBtnText: { fontFamily: Typeface.display, fontSize: 15, color: Colors.light.onPrimary },
  list: { gap: 12 },
  card: {
    padding: 16,
    borderRadius: 22,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 64, height: 64, borderRadius: 16, backgroundColor: Colors.light.softBlue },
  cardCopy: { flex: 1, gap: 4, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  productName: { flex: 1, fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  statusPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12 },
  statusPillText: { fontFamily: Typeface.bodyStrong, fontSize: 11 },
  brandMeta: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  totalStrong: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  dateMeta: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  stepper: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.light.border,
  },
  stepItem: { alignItems: 'center', gap: 4, flex: 1 },
  stepDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.light.border,
  },
  stepDotActive: { backgroundColor: Colors.light.primary },
  stepLabel: { fontFamily: Typeface.body, fontSize: 11, color: Colors.light.textSecondary },
  stepLabelActive: { fontFamily: Typeface.bodyStrong, color: Colors.light.primary },
  detailBox: { gap: 2 },
  detailText: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  detailNotes: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  problem: { fontFamily: Typeface.body, fontSize: 13, color: '#B54708', lineHeight: 19 },
  link: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary, textDecorationLine: 'underline' },
  reportBox: { gap: 10 },
  reportInput: {
    minHeight: 76,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
    padding: 12,
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.primary,
    textAlignVertical: 'top',
  },
  reportActions: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  reportSend: {
    height: 38,
    paddingHorizontal: 20,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
  },
  reportSendText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.onPrimary },
  reportClose: { paddingVertical: 8 },
  cancelBtn: {
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#FDA29B',
    backgroundColor: '#FEF3F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnDisabled: { opacity: 0.55 },
  cancelBtnText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
});
