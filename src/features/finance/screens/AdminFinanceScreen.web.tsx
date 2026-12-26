import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Chip, ClosetButton, ClosetField, IconButton } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { Closet } from '@/constants/theme';
import { authErrorMessage } from '@/features/auth/userProfile';
import { downloadCsvWeb } from '@/features/brands/analyticsApi';
import {
  fetchOrderProblems,
  formatCurrency,
  orderName,
  refundMessage,
  refundOrder,
  type OrderWithDetails,
} from '@/features/orders/ordersApi';
import { confirmAsync } from '@/features/portal/dialog';
import { Column, Columns, DataTable, Fields, Line, Pill, PortalCard, PortalIcons, PortalPage, portalText, Segments, Select, Stats, TextAction, TwoLines, type TableColumn } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import type { PayoutRow } from '@/lib/database.types';

import {
  brandMoneyCsv,
  dollars,
  FINANCE_RANGES,
  fetchBrandMoney,
  fetchFinanceOrders,
  fetchHoldDays,
  fetchPayouts,
  financeOrdersCsv,
  financeWindow,
  METHOD_LABELS,
  parseDollars,
  pausePayouts,
  recordPayout,
  releaseProblem,
  sendMessage,
  sendPayoutsNow,
  setCommission,
  setHoldDays,
  STRIPE_LABELS,
  sumMoney,
  type BrandMoney,
  type FinanceOrder,
  type FinanceRange,
  type ManualMethod,
} from '../financeApi';
import { OrdersTable, PayoutsList } from '../FinanceParts';

const METHODS: ManualMethod[] = ['bank_transfer', 'cash', 'other'];

/** YYYY-MM-DD on this computer's clock. */
function today(): string {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

type PayoutForm = { brandId: string; amount: string; paidOn: string; method: ManualMethod; reference: string };

export default function AdminFinanceScreen() {
  const [range, setRange] = useState<FinanceRange>('month');
  const [brandId, setBrandId] = useState<string | null>(null);
  const [rows, setRows] = useState<BrandMoney[]>([]);
  const [orders, setOrders] = useState<FinanceOrder[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [problems, setProblems] = useState<OrderWithDetails[]>([]);
  const [holdText, setHoldText] = useState('');
  const [savedHold, setSavedHold] = useState(3);
  const [rate, setRate] = useState<{ brandId: string; text: string } | null>(null);
  const [form, setForm] = useState<PayoutForm | null>(null);
  /** The brand whose other actions are showing. */
  const [openBrand, setOpenBrand] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const win = financeWindow(range);
      const [money, orderRows, payoutRows, problemRows, days] = await Promise.all([
        fetchBrandMoney(null, win),
        fetchFinanceOrders(brandId, win),
        fetchPayouts(brandId),
        fetchOrderProblems(),
        fetchHoldDays(),
      ]);
      setRows(money);
      setOrders(orderRows);
      setPayouts(payoutRows);
      setProblems(problemRows);
      setSavedHold(days);
      setHoldText((text) => text || String(days));
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [range, brandId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: 'admin-finance-live',
    tables: ['product_orders', 'order_alerts'],
    onChange: () => void load(),
  });

  const shown = useMemo(() => (brandId ? rows.filter((row) => row.brandId === brandId) : rows), [rows, brandId]);
  const totals = useMemo(() => sumMoney(shown), [shown]);
  const failed = payouts.filter((payout) => payout.status === 'failed');
  const finished = payouts.filter((payout) => payout.status === 'paid');

  /** Runs one action, shows what happened, then loads the new numbers. */
  const run = async (action: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ text: await action(), good: true });
      setForm(null);
      setRate(null);
    } catch (err) {
      setMessage({ text: authErrorMessage(err), good: false });
    } finally {
      setBusy(false);
      await load();
    }
  };

  const savePayout = (current: PayoutForm) =>
    run(async () => {
      const cents = parseDollars(current.amount);
      if (!cents) throw new Error('Enter an amount, such as 45.00.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(current.paidOn.trim())) throw new Error('Enter the date as YYYY-MM-DD.');
      await recordPayout({ ...current, paidOn: current.paidOn.trim(), cents });
      return `Recorded ${dollars(cents)}.`;
    });

  const startPayout = (row: BrandMoney) =>
    setForm({
      brandId: row.brandId,
      amount: (row.ready / 100).toFixed(2),
      paidOn: today(),
      method: 'bank_transfer',
      reference: '',
    });

  const togglePayouts = (row: BrandMoney) =>
    void run(async () => {
      await pausePayouts(row.brandId, !row.paused);
      return row.paused ? 'Payouts resumed.' : 'Payouts are on hold until you resume them.';
    });

  const refundProblem = async (order: OrderWithDetails) => {
    const ok = await confirmAsync(
      'Refund this order?',
      `${order.customerName} gets ${formatCurrency(order.totalAmount)} back for ${orderName(order)}. This can’t be undone.`,
      'Refund',
      true,
    );
    if (ok) await run(async () => refundMessage(await refundOrder(order.id)));
  };

  const columns: TableColumn<BrandMoney>[] = [
    {
      key: 'brand',
      title: 'Brand',
      flex: 1.5,
      render: (row) => (
        <TwoLines title={row.brandName} detail={`${row.orders} ${row.orders === 1 ? 'order' : 'orders'}`} />
      ),
    },
    { key: 'pending', title: 'Pending', width: 84, render: (row) => dollars(row.pending) },
    { key: 'hold', title: 'On hold', width: 78, render: (row) => dollars(row.onHold) },
    {
      key: 'ready',
      title: 'Ready to pay',
      width: 88,
      render: (row) => <Text style={portalText.strong}>{dollars(row.ready)}</Text>,
    },
    { key: 'paid', title: 'Paid out', width: 88, render: (row) => dollars(row.paidOut) },
    { key: 'rate', title: 'Commission', width: 72, render: (row) => `${row.rate}%` },
    {
      key: 'stripe',
      title: 'Stripe',
      width: 134,
      render: (row) =>
        row.paused ? (
          <Pill label="Payouts on hold" tone="brass" />
        ) : (
          <Pill
            label={STRIPE_LABELS[row.stripeStatus]}
            tone={row.stripeStatus === 'ready' ? 'olive' : row.stripeStatus === 'not_connected' ? 'rust' : 'brass'}
          />
        ),
    },
    {
      key: 'actions',
      width: 194,
      render: (row) => {
        const open = openBrand === row.brandId;
        return (
          <Line style={styles.actions}>
            {row.stripeStatus !== 'ready' ? (
              <ClosetButton
                label="Record payout"
                kind="quiet"
                compact
                disabled={busy || row.ready <= 0}
                onPress={() => startPayout(row)}
                style={styles.grow}
              />
            ) : row.paused ? (
              <ClosetButton
                label="Resume payouts"
                kind="quiet"
                compact
                disabled={busy}
                onPress={() => togglePayouts(row)}
                style={styles.grow}
              />
            ) : (
              <ClosetButton
                label="Send now"
                kind="navy"
                compact
                disabled={busy || row.ready <= 0}
                onPress={() => void run(async () => sendMessage(await sendPayoutsNow(row.brandId)))}
                style={styles.grow}
              />
            )}
            <IconButton
              icon={open ? PortalIcons.up : PortalIcons.down}
              tone="linen"
              label={open ? 'Hide the other actions' : `More for ${row.brandName}`}
              onPress={() => setOpenBrand(open ? null : row.brandId)}
            />
          </Line>
        );
      },
    },
  ];

  return (
    <PortalPage
      title="Finance"
      subtitle="Test payments, no real money"
      actions={
        <>
          <ClosetButton
            label="Export brands"
            kind="quiet"
            compact
            icon={PortalIcons.download}
            disabled={!shown.length}
            onPress={() => downloadCsvWeb(`closette-brands-${range}.csv`, brandMoneyCsv(shown))}
          />
          <ClosetButton
            label="Export orders"
            kind="quiet"
            compact
            icon={PortalIcons.download}
            disabled={!orders.length}
            onPress={() => downloadCsvWeb(`closette-finance-orders-${range}.csv`, financeOrdersCsv(orders))}
          />
        </>
      }>
      <Line>
        <Segments options={FINANCE_RANGES} value={range} onChange={setRange} />
        <Select
          label="Brand"
          options={[{ id: 'all', label: 'All brands' }, ...rows.map((row) => ({ id: row.brandId, label: row.brandName }))]}
          value={brandId ?? 'all'}
          onChange={(id) => setBrandId(id === 'all' ? null : id)}
        />
      </Line>

      {message ? <Text style={message.good ? portalText.good : portalText.error}>{message.text}</Text> : null}
      {loading ? <StatusBlock title="Loading finances" /> : null}
      {!loading && error ? (
        <StatusBlock title="Could not load finances" body={error} actionLabel="Try again" onAction={() => void load()} />
      ) : null}

      {!loading && !error ? (
        <>
          <Stats
            items={[
              { label: 'Sales', value: dollars(totals.sales) },
              {
                label: 'Commission earned',
                value: dollars(totals.commission),
                note: 'Stripe’s card fees come out of this',
              },
              { label: 'Owed to brands', value: dollars(totals.owed), note: 'As of now' },
              { label: 'Paid out', value: dollars(totals.paidOut) },
              { label: 'Refunded', value: dollars(totals.refunds) },
            ]}
          />

          {problems.length || failed.length ? (
            <PortalCard title="Needs your decision" meta="Money for these orders waits until you decide." tone="alert">
              {problems.map((order) => (
                <View key={order.id} style={styles.decision}>
                  <View style={styles.decisionWords}>
                    <TwoLines
                      title={`${orderName(order)}, ${order.brandName}, ${formatCurrency(order.totalAmount)}`}
                      detail={
                        order.paymentStatus === 'refund_failed'
                          ? `The refund failed: ${order.refundError ?? 'no reason given'}`
                          : `${order.customerName}: ${order.problemNote ?? ''}`
                      }
                      imageUrl={order.productImageUrl}
                    />
                  </View>
                  {order.paymentStatus === 'refund_failed' ? (
                    <ClosetButton
                      label="Try the refund again"
                      kind="navy"
                      compact
                      disabled={busy}
                      onPress={() => void run(async () => refundMessage(await refundOrder(order.id)))}
                    />
                  ) : (
                    <Line>
                      <ClosetButton
                        label="Pay the brand"
                        kind="quiet"
                        compact
                        disabled={busy}
                        onPress={() =>
                          void run(async () => {
                            await releaseProblem(order.id);
                            return 'Closed the problem. The brand will be paid.';
                          })
                        }
                      />
                      <ClosetButton
                        label="Refund the customer"
                        kind="navy"
                        compact
                        disabled={busy}
                        onPress={() => void refundProblem(order)}
                      />
                    </Line>
                  )}
                </View>
              ))}
              {failed.map((payout) => (
                <View key={payout.id} style={styles.decision}>
                  <View style={styles.decisionWords}>
                    <TwoLines
                      title={`Transfer to ${payout.brand_name} failed, ${dollars(Number(payout.amount_cents))}`}
                      detail={payout.failure_reason}
                    />
                  </View>
                  <ClosetButton
                    label="Try again"
                    kind="quiet"
                    compact
                    disabled={busy || !payout.brand_id}
                    onPress={() => void run(async () => sendMessage(await sendPayoutsNow(payout.brand_id as string)))}
                  />
                </View>
              ))}
            </PortalCard>
          ) : null}

          <PortalCard title="Brands" meta="Pending, on hold and ready are as of now. Paid out is for the period above.">
            {shown.length === 0 ? (
              <Text style={portalText.muted}>No brands yet.</Text>
            ) : (
              <DataTable
                columns={columns}
                rows={shown}
                keyOf={(row) => row.brandId}
                more={(row) =>
                  openBrand === row.brandId || form?.brandId === row.brandId ? (
                    <View style={styles.more}>
                      <Line>
                        {row.stripeStatus === 'ready' ? (
                          <>
                            {!row.paused ? (
                              <ClosetButton
                                label="Hold payouts"
                                kind="quiet"
                                compact
                                disabled={busy}
                                onPress={() => togglePayouts(row)}
                              />
                            ) : null}
                            <ClosetButton
                              label="Record payout"
                              kind="quiet"
                              compact
                              disabled={busy || row.ready <= 0}
                              onPress={() => startPayout(row)}
                            />
                          </>
                        ) : null}
                        {rate?.brandId === row.brandId ? (
                          <>
                            <View style={styles.small}>
                              <ClosetField
                                onIvory
                                accessibilityLabel={`Commission for ${row.brandName}`}
                                value={rate.text}
                                onChangeText={(text) => setRate({ brandId: row.brandId, text })}
                                keyboardType="decimal-pad"
                              />
                            </View>
                            <ClosetButton
                              label="Save %"
                              kind="navy"
                              compact
                              disabled={busy}
                              onPress={() =>
                                void run(async () => {
                                  const value = rate.text.trim() === '' ? NaN : Number(rate.text);
                                  if (!Number.isFinite(value)) throw new Error('Enter a rate from 0 to 90.');
                                  await setCommission(row.brandId, value);
                                  return `${row.brandName} now pays ${value}% on new orders.`;
                                })
                              }
                            />
                            <TextAction label="Close" tone="muted" onPress={() => setRate(null)} />
                          </>
                        ) : (
                          <ClosetButton
                            label="Change commission"
                            kind="quiet"
                            compact
                            disabled={busy}
                            onPress={() => setRate({ brandId: row.brandId, text: String(row.rate) })}
                          />
                        )}
                      </Line>
                      {form?.brandId === row.brandId ? (
                        <>
                          <Fields>
                            <ClosetField
                              label="Amount in dollars"
                              onIvory
                              value={form.amount}
                              onChangeText={(amount) => setForm({ ...form, amount })}
                              keyboardType="decimal-pad"
                              placeholder="45.00"
                            />
                            <ClosetField
                              label="Date paid"
                              onIvory
                              value={form.paidOn}
                              onChangeText={(paidOn) => setForm({ ...form, paidOn })}
                              placeholder="YYYY-MM-DD"
                            />
                            <ClosetField
                              label="Reference (optional)"
                              onIvory
                              value={form.reference}
                              onChangeText={(reference) => setForm({ ...form, reference })}
                              maxLength={120}
                            />
                          </Fields>
                          <Line>
                            {METHODS.map((method) => (
                              <Chip
                                key={method}
                                label={METHOD_LABELS[method]}
                                onIvory
                                on={form.method === method}
                                onPress={() => setForm({ ...form, method })}
                              />
                            ))}
                            <ClosetButton
                              label="Save payout"
                              kind="navy"
                              compact
                              disabled={busy}
                              onPress={() => void savePayout(form)}
                            />
                            <TextAction label="Close" tone="muted" onPress={() => setForm(null)} />
                          </Line>
                        </>
                      ) : null}
                    </View>
                  ) : null
                }
              />
            )}
            <Line style={styles.hold}>
              <Text style={portalText.body}>Money is ready to pay</Text>
              <View style={styles.small}>
                <ClosetField
                  onIvory
                  accessibilityLabel="Days on hold after delivery"
                  value={holdText}
                  onChangeText={setHoldText}
                  keyboardType="number-pad"
                />
              </View>
              <Text style={portalText.body}>days after delivery</Text>
              {holdText.trim() !== String(savedHold) ? (
                <ClosetButton
                  label="Save"
                  kind="navy"
                  compact
                  disabled={busy}
                  onPress={() =>
                    void run(async () => {
                      if (!/^\d{1,2}$/.test(holdText.trim())) throw new Error('Enter a number of days from 0 to 60.');
                      await setHoldDays(Number(holdText));
                      return 'Saved. This applies to every delivered order that isn’t paid out yet.';
                    })
                  }
                />
              ) : null}
            </Line>
          </PortalCard>

          <Columns>
            <Column flex={2.6}>
              <PortalCard title="Orders">
                <OrdersTable orders={orders} showBrand />
              </PortalCard>
            </Column>
            <Column>
              <PortalCard title="Payouts">
                <View>
                  <PayoutsList payouts={finished} showBrand />
                </View>
              </PortalCard>
            </Column>
          </Columns>
        </>
      ) : null}
    </PortalPage>
  );
}

const styles = StyleSheet.create({
  actions: { gap: 8 },
  grow: { flexGrow: 1, paddingHorizontal: 10 },
  decision: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 14 },
  decisionWords: { flexGrow: 1, flexShrink: 1, flexBasis: 260 },
  more: { gap: 14, marginBottom: 14, padding: 18, borderRadius: 14, backgroundColor: Closet.ivory },
  small: { width: 76 },
  hold: { paddingTop: 16, borderTopWidth: 1, borderTopColor: Closet.linen },
});
