import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Chip,
  ClosetButton,
  ClosetField,
  EmptyHangers,
  Hook,
  HookLoader,
  TopBar,
} from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { authErrorMessage } from '@/features/auth/userProfile';
import { OutfitSheet } from '@/features/calendar/components/SheetKit';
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
  pending: { bg: Closet.linen, fg: Closet.ink, label: 'Pending' },
  confirmed: { bg: Closet.brassLight, fg: Closet.ink, label: 'Confirmed' },
  shipped: { bg: Closet.ivory, fg: Closet.ink, label: 'Shipped' },
  delivered: { bg: Closet.olive, fg: Closet.night, label: 'Delivered' },
  cancelled: { bg: Closet.rustTint, fg: Closet.rust, label: 'Cancelled' },
  returned: { bg: Closet.rustTint, fg: Closet.rust, label: 'Returned' },
};

/** Quick starts for the report. */
const PROBLEMS = ['Wrong size', 'Wrong item', 'Damaged', 'Never arrived'];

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
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <TopBar title="Order history" onBack={() => router.back()} />
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}>
          {STATUS_FILTERS.map((status) => (
            <Chip
              key={status}
              label={status === 'all' ? `All (${orders.length})` : STATUS_STYLE[status].label}
              on={statusFilter === status}
              onPress={() => setStatusFilter(status)}
            />
          ))}
        </ScrollView>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {error && !reporting ? <Text style={styles.error}>{error}</Text> : null}

        {loading ? (
          <HookLoader body="Loading your orders…" style={styles.wait} />
        ) : visible.length === 0 ? (
          <View style={styles.empty}>
            <EmptyHangers count={3} lit={1} onNavy />
            <Text style={styles.emptyTitle}>
              {orders.length === 0 ? 'No orders yet' : 'No orders with this status'}
            </Text>
            <Text style={styles.emptyBody}>
              {orders.length === 0
                ? 'When you buy something from the shop, you can follow it here.'
                : 'Choose All to see every order.'}
            </Text>
            {orders.length === 0 ? (
              <ClosetButton label="Start shopping" onPress={() => router.replace('/shop')} style={styles.emptyButton} />
            ) : null}
          </View>
        ) : (
          visible.map((order) => {
            const pill = STATUS_STYLE[order.status];
            const at = STEPS.indexOf(order.status);
            const canReport =
              order.status === 'delivered' && order.paymentStatus === 'paid' && order.problemStatus !== 'open';
            const hasReceipt = Boolean(order.checkoutId && receipts.has(order.checkoutId));
            const canCancel = Boolean(
              refundAction(order, 'shopper') ||
                (order.paymentStatus === 'before_payments' && order.status === 'pending'),
            );
            return (
              <View key={order.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={styles.words}>
                    <Text style={styles.name} numberOfLines={1}>
                      {order.brandName}
                    </Text>
                    <Text style={styles.meta}>Ordered {formatDate(order.createdAt)}</Text>
                  </View>
                  <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                    <Text style={[styles.pillText, { color: pill.fg }]}>{pill.label}</Text>
                  </View>
                </View>

                <View style={styles.product}>
                  <View style={styles.thumb}>
                    {order.productImageUrl ? (
                      <Image source={{ uri: order.productImageUrl }} style={styles.thumbImage} contentFit="contain" />
                    ) : null}
                  </View>
                  <View style={styles.words}>
                    <Text style={styles.name} numberOfLines={2}>
                      {orderName(order)}
                    </Text>
                    <Text style={styles.meta}>
                      {[`Quantity ${order.quantity}`, PAYMENT_TEXT[order.paymentStatus]].filter(Boolean).join(', ')}
                    </Text>
                  </View>
                  <Text style={styles.price}>{formatCurrency(order.totalAmount)}</Text>
                </View>

                {at >= 0 ? (
                  <View
                    accessible
                    accessibilityLabel={`${pill.label}, step ${at + 1} of ${STEPS.length}`}
                    style={styles.steps}>
                    {STEPS.map((step, index) => (
                      <View key={step} style={styles.step}>
                        <View style={styles.stepLine}>
                          <View
                            style={[styles.rail, index > 0 && (index <= at ? styles.railOn : styles.railOff)]}
                          />
                          {index === at ? (
                            <Hook size={22} />
                          ) : (
                            <View style={[styles.dot, index < at && styles.dotOn]} />
                          )}
                          <View
                            style={[
                              styles.rail,
                              index < STEPS.length - 1 && (index < at ? styles.railOn : styles.railOff),
                            ]}
                          />
                        </View>
                        <Text style={[styles.stepText, index <= at && styles.stepTextOn]}>
                          {STATUS_STYLE[step].label}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}

                <Text style={styles.meta}>
                  To {order.customerLocation}, {order.customerPhone}
                  {order.notes ? `\nNote: ${order.notes}` : ''}
                </Text>

                {order.problemStatus ? (
                  <Text style={styles.problem}>
                    {order.problemStatus === 'open'
                      ? `You reported: “${order.problemNote ?? ''}” Closette is looking into it.`
                      : 'The problem you reported is resolved.'}
                  </Text>
                ) : null}

                {hasReceipt || canReport ? (
                  <View style={styles.buttons}>
                    {hasReceipt ? (
                      <ClosetButton
                        label="View receipt"
                        kind="line"
                        compact
                        style={styles.half}
                        onPress={() => setReceiptId(order.checkoutId)}
                      />
                    ) : null}
                    {canReport ? (
                      <ClosetButton
                        label="Report a problem"
                        kind="line"
                        compact
                        style={styles.half}
                        onPress={() => {
                          setError(null);
                          setReporting({ id: order.id, note: '', busy: false });
                        }}
                      />
                    ) : null}
                  </View>
                ) : null}
                {canCancel ? (
                  <ClosetButton
                    label="Cancel order"
                    kind="danger"
                    compact
                    busy={cancellingId === order.id}
                    disabled={cancellingId === order.id}
                    onPress={() => void handleCancelOrder(order)}
                  />
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      {openReceipt ? <ReceiptSheet receipt={openReceipt} onClose={() => setReceiptId(null)} /> : null}
      {reporting ? (
        <OutfitSheet
          title="Report a problem"
          subtitle="What’s wrong with your order?"
          onClose={() => {
            setReporting(null);
            setError(null);
          }}>
          <View style={styles.problems}>
            {PROBLEMS.map((label) => {
              const on = reporting.note.startsWith(label);
              return (
                <Chip
                  key={label}
                  label={label}
                  onIvory
                  on={on}
                  onPress={() => {
                    const old = PROBLEMS.find((entry) => reporting.note.startsWith(entry));
                    const rest = (old ? reporting.note.slice(old.length) : reporting.note).replace(/^[.\s]+/, '');
                    const start = on ? '' : `${label}. `;
                    setReporting({ ...reporting, note: `${start}${rest}`.slice(0, 500) });
                  }}
                />
              );
            })}
          </View>
          <ClosetField
            label="Tell us more"
            onIvory
            multiline
            maxLength={500}
            value={reporting.note}
            onChangeText={(note) => setReporting({ ...reporting, note })}
            placeholder="What happened?"
          />
          <Text style={styles.sheetNote}>The brand isn’t paid until this is sorted out.</Text>
          {error ? <Text style={styles.sheetError}>{error}</Text> : null}
          <ClosetButton
            label="Send"
            kind="navy"
            busy={reporting.busy}
            disabled={reporting.busy}
            onPress={() => void sendReport()}
          />
        </OutfitSheet>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  chips: { gap: 8, paddingHorizontal: PageGutter, paddingTop: 4, paddingBottom: 14 },
  content: { paddingHorizontal: PageGutter, paddingBottom: 48, gap: 14 },
  wait: { height: 320 },
  error: {
    ...Type.small,
    color: Closet.ivory,
    overflow: 'hidden',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Closet.rust,
    backgroundColor: Closet.rustTint,
  },
  empty: { alignItems: 'center', gap: 10, paddingTop: 48 },
  emptyTitle: { ...Type.heading, color: Closet.ivory, marginTop: 14 },
  emptyBody: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  emptyButton: { alignSelf: 'stretch', marginTop: 14 },
  card: { gap: 14, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: Closet.edge, ...Surface.drawer },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  words: { flex: 1, gap: 1 },
  name: { ...Type.label, color: Closet.ivory },
  meta: { ...Type.small, color: Closet.muted },
  pill: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 13 },
  pillText: { ...Type.tiny },
  product: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 58, height: 64, borderRadius: 10, padding: 5, backgroundColor: Closet.lining },
  thumbImage: { width: '100%', height: '100%' },
  price: { ...Type.label, color: Closet.brassLight },
  steps: { flexDirection: 'row' },
  step: { flex: 1, alignItems: 'center', gap: 4 },
  stepLine: { height: 24, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 4 },
  rail: { flex: 1, height: 3, borderRadius: 2 },
  railOn: { backgroundColor: Closet.brass },
  railOff: { backgroundColor: Closet.edge },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: Closet.edge },
  dotOn: { backgroundColor: Closet.brass },
  stepText: { ...Type.tiny, color: Closet.muted },
  stepTextOn: { color: Closet.brassLight },
  problem: { ...Type.small, color: Closet.brassLight },
  buttons: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, paddingHorizontal: 8 },
  problems: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sheetNote: { ...Type.small, color: Closet.mutedInk },
  sheetError: { ...Type.smallBold, color: Closet.rustInk },
});
