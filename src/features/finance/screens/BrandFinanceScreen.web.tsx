import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';

import { StatusBlock } from '@/components/FormKit';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { downloadCsvWeb } from '@/features/brands/analyticsApi';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';
import type { PayoutRow, StripeStatus } from '@/lib/database.types';

import {
  dollars,
  FINANCE_RANGES,
  fetchBrandMoney,
  fetchFinanceOrders,
  fetchHoldDays,
  fetchPayouts,
  fetchStatement,
  fetchStripeStatus,
  financeOrdersCsv,
  financeWindow,
  monthWindow,
  startStripeForm,
  statementCsv,
  STRIPE_LABELS,
  type BrandMoney,
  type FinanceOrder,
  type FinanceRange,
  type Statement,
} from '../financeApi';
import { Button, Chip, OrdersTable, Panel, parts, PayoutsList, Tile } from '../FinanceParts';

const STRIPE_TEXT: Record<StripeStatus, string> = {
  not_connected: 'Link a Stripe account to be paid automatically. Without one, Closette pays you by bank transfer or cash.',
  details_needed: 'Stripe needs a few more details before it can pay you.',
  ready: 'Money that’s ready is sent to your Stripe account every hour.',
};

export default function BrandFinanceScreen() {
  const { brandId, brandActive } = useAuth();
  const params = useLocalSearchParams<{ stripe?: string }>();
  const [range, setRange] = useState<FinanceRange>('month');
  const [money, setMoney] = useState<BrandMoney | null>(null);
  const [orders, setOrders] = useState<FinanceOrder[]>([]);
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [holdDays, setHoldDays] = useState(3);
  const [monthsAgo, setMonthsAgo] = useState(0);
  const [statement, setStatement] = useState<Statement | null>(null);
  const [stripe, setStripe] = useState<StripeStatus | null>(null);
  const [stripeError, setStripeError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!brandId) return;
    try {
      setError(null);
      const win = financeWindow(range);
      const [rows, orderRows, payoutRows, days, summary] = await Promise.all([
        fetchBrandMoney(brandId, win),
        fetchFinanceOrders(brandId, win),
        fetchPayouts(brandId),
        fetchHoldDays(),
        fetchStatement(brandId, monthWindow(monthsAgo)),
      ]);
      setMoney(rows[0] ?? null);
      setOrders(orderRows);
      setPayouts(payoutRows);
      setHoldDays(days);
      setStatement(summary);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [brandId, range, monthsAgo]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // Asks Stripe each time the page opens, and when it sends the brand back.
  useEffect(() => {
    if (!brandId || !brandActive) return;
    let open = true;
    fetchStripeStatus()
      .then((status) => {
        if (open) setStripe(status);
      })
      .catch((err) => {
        if (open) setStripeError(authErrorMessage(err));
      });
    return () => {
      open = false;
    };
  }, [brandId, brandActive, params.stripe]);

  useRealtimeRefresh({
    channel: `brand-finance-${brandId ?? 'none'}`,
    tables: ['product_orders', 'order_alerts'],
    onChange: () => void load(),
    enabled: Boolean(brandId),
  });

  const connect = async () => {
    setOpening(true);
    setStripeError(null);
    try {
      window.location.assign(await startStripeForm());
    } catch (err) {
      setStripeError(authErrorMessage(err));
      setOpening(false);
    }
  };

  const downloadStatement = async () => {
    if (!brandId || !statement || !money) return;
    const month = monthWindow(monthsAgo);
    try {
      const monthOrders = await fetchFinanceOrders(brandId, month);
      downloadCsvWeb(
        `closette-statement-${month.label.replace(' ', '-').toLowerCase()}.csv`,
        statementCsv(money.brandName, month.label, statement, monthOrders),
      );
    } catch (err) {
      setError(authErrorMessage(err));
    }
  };

  if (!brandActive) return <InactiveBrandNotice />;

  const status = stripe ?? money?.stripeStatus ?? 'not_connected';
  const month = monthWindow(monthsAgo);

  return (
    <SafeAreaView style={parts.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={parts.content}>
        <View style={parts.header}>
          <View>
            <Text style={parts.title}>Finance</Text>
            <Text style={parts.testNote}>Test payments, no real money</Text>
          </View>
        </View>

        <Panel title="Stripe" meta={STRIPE_TEXT[status]}>
          <View style={parts.line}>
            <Text style={status === 'ready' ? parts.good : parts.tdStrong}>{STRIPE_LABELS[status]}</Text>
            {status !== 'ready' ? (
              <Button
                tone="main"
                disabled={opening}
                label={opening ? 'Opening Stripe…' : status === 'details_needed' ? 'Continue on Stripe' : 'Connect Stripe'}
                onPress={() => void connect()}
              />
            ) : null}
          </View>
          {params.stripe === 'expired' && status !== 'ready' ? (
            <Text style={parts.muted}>That Stripe link expired. Press the button to get a new one.</Text>
          ) : null}
          {money?.paused ? <Text style={parts.muted}>Closette has paused your payouts. Contact us to find out why.</Text> : null}
          {stripeError ? <Text style={parts.error}>{stripeError}</Text> : null}
        </Panel>

        {loading ? <StatusBlock title="Loading your finances" /> : null}
        {!loading && error ? (
          <StatusBlock title="Could not load finances" body={error} actionLabel="Try again" onAction={() => void load()} />
        ) : null}

        {!loading && !error && money ? (
          <>
            <View style={parts.tiles}>
              <Tile label="Pending" value={dollars(money.pending)} note="Paid by the customer, not delivered yet" />
              <Tile
                label="On hold"
                value={dollars(money.onHold)}
                note={
                  holdDays > 0
                    ? `Delivered less than ${holdDays} ${holdDays === 1 ? 'day' : 'days'} ago, or a problem was reported`
                    : 'A problem was reported'
                }
              />
              <Tile
                label="Ready to pay"
                value={dollars(money.ready)}
                note={money.ready < 0 ? 'Taken from your next payout, for a refunded order' : 'Can be paid to you now'}
              />
              <Tile label="Paid out" value={dollars(money.paidOut)} note="Already sent to you in this period" />
            </View>

            <View style={parts.line}>
              {FINANCE_RANGES.map((item) => (
                <Chip key={item.id} label={item.label} active={range === item.id} onPress={() => setRange(item.id)} />
              ))}
            </View>

            <Panel title="Orders" meta={`Closette keeps ${money.rate}% of new orders. Older orders keep the rate they were paid with.`}>
              <OrdersTable orders={orders} showBrand={false} />
              {orders.length ? (
                <View style={parts.line}>
                  <Button
                    label="Export CSV"
                    onPress={() => downloadCsvWeb(`closette-orders-${range}.csv`, financeOrdersCsv(orders))}
                  />
                </View>
              ) : null}
            </Panel>

            <Panel title="Monthly statement" meta={month.label}>
              {statement ? (
                <View style={parts.tiles}>
                  <Tile label="Owed at the start" value={dollars(statement.opening)} />
                  <Tile label="Your share of sales" value={dollars(statement.sales)} />
                  <Tile label="Refunds" value={dollars(statement.refunds)} />
                  <Tile label="Paid to you" value={dollars(statement.payouts)} />
                  <Tile label="Owed at the end" value={dollars(statement.closing)} />
                </View>
              ) : null}
              <View style={parts.line}>
                <Button label="Month before" onPress={() => setMonthsAgo((value) => value + 1)} />
                <Button label="Month after" disabled={monthsAgo === 0} onPress={() => setMonthsAgo((value) => value - 1)} />
                <Button tone="main" label="Download statement" onPress={() => void downloadStatement()} />
              </View>
            </Panel>

            <Panel title="Payouts">
              <PayoutsList payouts={payouts} showBrand={false} />
            </Panel>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
