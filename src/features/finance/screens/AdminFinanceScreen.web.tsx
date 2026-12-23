import { useCallback, useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { Colors } from '@/constants/theme';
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
import { Button, Chip, OrdersTable, Panel, parts, PayoutsList, Tile } from '../FinanceParts';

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

  const refundProblem = async (order: OrderWithDetails) => {
    const ok = await confirmAsync(
      'Refund this order?',
      `${order.customerName} gets ${formatCurrency(order.totalAmount)} back for ${orderName(order)}. This can’t be undone.`,
      'Refund',
      true,
    );
    if (ok) await run(async () => refundMessage(await refundOrder(order.id)));
  };

  return (
    <SafeAreaView style={parts.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={parts.content}>
        <View style={parts.header}>
          <View>
            <Text style={parts.title}>Finance</Text>
            <Text style={parts.testNote}>Test payments, no real money</Text>
          </View>
          <View style={parts.line}>
            <Button
              label="Export brands"
              disabled={!shown.length}
              onPress={() => downloadCsvWeb(`closette-brands-${range}.csv`, brandMoneyCsv(shown))}
            />
            <Button
              label="Export orders"
              disabled={!orders.length}
              onPress={() => downloadCsvWeb(`closette-finance-orders-${range}.csv`, financeOrdersCsv(orders))}
            />
          </View>
        </View>

        <View style={parts.line}>
          {FINANCE_RANGES.map((item) => (
            <Chip key={item.id} label={item.label} active={range === item.id} onPress={() => setRange(item.id)} />
          ))}
        </View>
        <View style={parts.line}>
          <Chip label="All brands" active={!brandId} onPress={() => setBrandId(null)} />
          {rows.map((row) => (
            <Chip
              key={row.brandId}
              label={row.brandName}
              active={brandId === row.brandId}
              onPress={() => setBrandId(row.brandId)}
            />
          ))}
        </View>

        {message ? <Text style={message.good ? parts.good : parts.error}>{message.text}</Text> : null}
        {loading ? <StatusBlock title="Loading finances" /> : null}
        {!loading && error ? (
          <StatusBlock title="Could not load finances" body={error} actionLabel="Try again" onAction={() => void load()} />
        ) : null}

        {!loading && !error ? (
          <>
            <View style={parts.tiles}>
              <Tile label="Sales" value={dollars(totals.sales)} />
              <Tile label="Commission earned" value={dollars(totals.commission)} note="Stripe’s card fees come out of this" />
              <Tile label="Owed to brands" value={dollars(totals.owed)} note="As of now" />
              <Tile label="Paid out" value={dollars(totals.paidOut)} />
              <Tile label="Refunded" value={dollars(totals.refunds)} />
            </View>

            {problems.length || failed.length ? (
              <Panel title="Needs your decision" meta="Money for these orders waits until you decide.">
                {problems.map((order) => (
                  <View key={order.id} style={parts.payout}>
                    <View style={parts.payoutCopy}>
                      <Text style={parts.tdStrong}>
                        {orderName(order)} · {order.brandName} · {formatCurrency(order.totalAmount)}
                      </Text>
                      <Text style={parts.muted}>
                        {order.paymentStatus === 'refund_failed'
                          ? `The refund failed: ${order.refundError ?? 'no reason given'}`
                          : `${order.customerName}: ${order.problemNote ?? ''}`}
                      </Text>
                    </View>
                    {order.paymentStatus === 'refund_failed' ? (
                      <Button
                        disabled={busy}
                        label="Try the refund again"
                        onPress={() => void run(async () => refundMessage(await refundOrder(order.id)))}
                      />
                    ) : (
                      <View style={parts.line}>
                        <Button
                          disabled={busy}
                          label="Pay the brand"
                          onPress={() =>
                            void run(async () => {
                              await releaseProblem(order.id);
                              return 'Closed the problem. The brand will be paid.';
                            })
                          }
                        />
                        <Button
                          tone="danger"
                          disabled={busy}
                          label="Refund the customer"
                          onPress={() => void refundProblem(order)}
                        />
                      </View>
                    )}
                  </View>
                ))}
                {failed.map((payout) => (
                  <View key={payout.id} style={parts.payout}>
                    <View style={parts.payoutCopy}>
                      <Text style={parts.tdStrong}>
                        Transfer to {payout.brand_name} failed · {dollars(Number(payout.amount_cents))}
                      </Text>
                      <Text style={parts.muted}>{payout.failure_reason}</Text>
                    </View>
                    <Button
                      disabled={busy || !payout.brand_id}
                      label="Try again"
                      onPress={() => void run(async () => sendMessage(await sendPayoutsNow(payout.brand_id as string)))}
                    />
                  </View>
                ))}
              </Panel>
            ) : null}

            <Panel title="Brands" meta="Pending, on hold and ready are as of now. Paid out is for the period above.">
              {shown.length === 0 ? <Text style={parts.muted}>No brands yet.</Text> : null}
              <ScrollView horizontal contentContainerStyle={parts.tableWrap}>
                <View style={[parts.table, { minWidth: 900 }]}>
                  <View style={parts.row}>
                    <Text style={[parts.th, parts.wide]}>Brand</Text>
                    <Text style={[parts.th, parts.num]}>Pending</Text>
                    <Text style={[parts.th, parts.num]}>On hold</Text>
                    <Text style={[parts.th, parts.num]}>Ready to pay</Text>
                    <Text style={[parts.th, parts.num]}>Paid out</Text>
                    <Text style={[parts.th, parts.status]}>Stripe</Text>
                  </View>
                  {shown.map((row) => (
                    <View key={row.brandId} style={parts.rowLine}>
                      <View style={parts.row}>
                        <View style={parts.wide}>
                          <Text style={parts.tdStrong} numberOfLines={1}>
                            {row.brandName}
                          </Text>
                          <Text style={parts.muted}>
                            {row.rate}% commission · {row.orders} {row.orders === 1 ? 'order' : 'orders'}
                          </Text>
                        </View>
                        <Text style={[parts.td, parts.num]}>{dollars(row.pending)}</Text>
                        <Text style={[parts.td, parts.num]}>{dollars(row.onHold)}</Text>
                        <Text style={[parts.tdStrong, parts.num]}>{dollars(row.ready)}</Text>
                        <Text style={[parts.td, parts.num]}>{dollars(row.paidOut)}</Text>
                        <Text style={[parts.td, parts.status]}>
                          {STRIPE_LABELS[row.stripeStatus]}
                          {row.paused ? ' · Paused' : ''}
                        </Text>
                      </View>
                      <View style={[parts.line, { paddingBottom: 12 }]}>
                        {row.stripeStatus === 'ready' ? (
                          <>
                            <Button
                              tone="main"
                              disabled={busy || row.ready <= 0 || row.paused}
                              label="Send now"
                              onPress={() => void run(async () => sendMessage(await sendPayoutsNow(row.brandId)))}
                            />
                            <Button
                              disabled={busy}
                              label={row.paused ? 'Resume payouts' : 'Hold payouts'}
                              onPress={() =>
                                void run(async () => {
                                  await pausePayouts(row.brandId, !row.paused);
                                  return row.paused ? 'Payouts resumed.' : 'Payouts are on hold until you resume them.';
                                })
                              }
                            />
                          </>
                        ) : null}
                        <Button
                          disabled={busy || row.ready <= 0}
                          label="Record payout"
                          onPress={() =>
                            setForm({
                              brandId: row.brandId,
                              amount: (row.ready / 100).toFixed(2),
                              paidOn: today(),
                              method: 'bank_transfer',
                              reference: '',
                            })
                          }
                        />
                        {rate?.brandId === row.brandId ? (
                          <>
                            <TextInput
                              accessibilityLabel={`Commission for ${row.brandName}`}
                              value={rate.text}
                              onChangeText={(text) => setRate({ brandId: row.brandId, text })}
                              keyboardType="decimal-pad"
                              style={[parts.input, parts.smallInput]}
                            />
                            <Button
                              tone="main"
                              disabled={busy}
                              label="Save %"
                              onPress={() =>
                                void run(async () => {
                                  const value = rate.text.trim() === '' ? NaN : Number(rate.text);
                                  if (!Number.isFinite(value)) throw new Error('Enter a rate from 0 to 90.');
                                  await setCommission(row.brandId, value);
                                  return `${row.brandName} now pays ${value}% on new orders.`;
                                })
                              }
                            />
                            <Button label="Close" onPress={() => setRate(null)} />
                          </>
                        ) : (
                          <Button
                            disabled={busy}
                            label="Change rate"
                            onPress={() => setRate({ brandId: row.brandId, text: String(row.rate) })}
                          />
                        )}
                      </View>
                      {form?.brandId === row.brandId ? (
                        <View style={[parts.line, { paddingBottom: 14 }]}>
                          <TextInput
                            accessibilityLabel="Amount in dollars"
                            value={form.amount}
                            onChangeText={(amount) => setForm({ ...form, amount })}
                            keyboardType="decimal-pad"
                            placeholder="Amount"
                            placeholderTextColor={Colors.light.textSecondary}
                            style={parts.input}
                          />
                          <TextInput
                            accessibilityLabel="Date paid"
                            value={form.paidOn}
                            onChangeText={(paidOn) => setForm({ ...form, paidOn })}
                            placeholder="YYYY-MM-DD"
                            placeholderTextColor={Colors.light.textSecondary}
                            style={parts.input}
                          />
                          {METHODS.map((method) => (
                            <Chip
                              key={method}
                              label={METHOD_LABELS[method]}
                              active={form.method === method}
                              onPress={() => setForm({ ...form, method })}
                            />
                          ))}
                          <TextInput
                            accessibilityLabel="Reference"
                            value={form.reference}
                            onChangeText={(reference) => setForm({ ...form, reference })}
                            placeholder="Reference (optional)"
                            placeholderTextColor={Colors.light.textSecondary}
                            maxLength={120}
                            style={[parts.input, { minWidth: 180 }]}
                          />
                          <Button tone="main" disabled={busy} label="Save payout" onPress={() => void savePayout(form)} />
                          <Button label="Close" onPress={() => setForm(null)} />
                        </View>
                      ) : null}
                    </View>
                  ))}
                </View>
              </ScrollView>
              <View style={parts.line}>
                <Text style={parts.td}>Money is ready to pay</Text>
                <TextInput
                  accessibilityLabel="Days on hold after delivery"
                  value={holdText}
                  onChangeText={setHoldText}
                  keyboardType="number-pad"
                  style={[parts.input, parts.smallInput]}
                />
                <Text style={parts.td}>days after delivery</Text>
                {holdText.trim() !== String(savedHold) ? (
                  <Button
                    tone="main"
                    disabled={busy}
                    label="Save"
                    onPress={() =>
                      void run(async () => {
                        if (!/^\d{1,2}$/.test(holdText.trim())) throw new Error('Enter a number of days from 0 to 60.');
                        await setHoldDays(Number(holdText));
                        return 'Saved. This applies to every delivered order that isn’t paid out yet.';
                      })
                    }
                  />
                ) : null}
              </View>
            </Panel>

            <Panel title="Orders">
              <OrdersTable orders={orders} showBrand />
            </Panel>

            <Panel title="Payouts">
              <PayoutsList payouts={finished} showBrand />
            </Panel>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
