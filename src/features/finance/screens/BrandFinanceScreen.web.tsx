import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';

import { ClosetButton, IconButton, Icons } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { downloadCsvWeb } from '@/features/brands/analyticsApi';
import { InactiveBrandNotice } from '@/features/brands/components/InactiveBrandNotice';
import { Column, Columns, Fact, Line, Notice, PortalCard, PortalIcons, PortalPage, portalText, Segments, Stats } from '@/features/portal/ui';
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
import { OrdersTable, PayoutsList } from '../FinanceParts';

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
    <PortalPage
      title="Finance"
      subtitle="Test payments, no real money"
      actions={
        <>
          <Segments options={FINANCE_RANGES} value={range} onChange={setRange} />
          <ClosetButton
            label="Export CSV"
            kind="quiet"
            compact
            icon={PortalIcons.download}
            disabled={!orders.length}
            onPress={() => downloadCsvWeb(`closette-orders-${range}.csv`, financeOrdersCsv(orders))}
          />
        </>
      }>
      <Notice
        title={status === 'ready' ? 'Stripe is connected' : `Stripe: ${STRIPE_LABELS[status].toLowerCase()}`}
        body={STRIPE_TEXT[status]}
        icon={status === 'ready' ? Icons.check : undefined}
        busy={opening}
        action={status === 'ready' ? undefined : status === 'details_needed' ? 'Continue on Stripe' : 'Connect Stripe'}
        onAction={() => void connect()}
      />
      {params.stripe === 'expired' && status !== 'ready' ? (
        <Text style={portalText.muted}>That Stripe link expired. Press the button to get a new one.</Text>
      ) : null}
      {money?.paused ? (
        <Text style={portalText.error}>Closette has paused your payouts. Contact us to find out why.</Text>
      ) : null}
      {stripeError ? <Text style={portalText.error}>{stripeError}</Text> : null}

      {loading ? <StatusBlock title="Loading your finances" /> : null}
      {!loading && error ? (
        <StatusBlock title="Could not load finances" body={error} actionLabel="Try again" onAction={() => void load()} />
      ) : null}

      {!loading && !error && money ? (
        <>
          <Stats
            items={[
              { label: 'Pending', value: dollars(money.pending), note: 'Paid by the customer, not delivered yet' },
              {
                label: 'On hold',
                value: dollars(money.onHold),
                note:
                  holdDays > 0
                    ? `Delivered less than ${holdDays} ${holdDays === 1 ? 'day' : 'days'} ago, or a problem was reported`
                    : 'A problem was reported',
              },
              {
                label: 'Ready to pay',
                value: dollars(money.ready),
                note: money.ready < 0 ? 'Taken from your next payout, for a refunded order' : 'Can be paid to you now',
                tone: money.ready > 0 ? 'good' : undefined,
              },
              { label: 'Paid out', value: dollars(money.paidOut), note: 'Already sent to you in this period' },
            ]}
          />

          <Columns>
            <Column flex={2.6}>
              <PortalCard
                title="Orders"
                meta={`Closette keeps ${money.rate}% of new orders. Older orders keep the rate they were paid with.`}>
                <OrdersTable orders={orders} showBrand={false} />
              </PortalCard>
            </Column>
            <Column>
              <PortalCard title="Payouts">
                <View>
                  <PayoutsList payouts={payouts} showBrand={false} />
                </View>
              </PortalCard>
              <PortalCard
                title={month.label}
                meta="Monthly statement"
                right={
                  <Line>
                    <IconButton
                      icon={PortalIcons.left}
                      tone="linen"
                      size={34}
                      label="Month before"
                      onPress={() => setMonthsAgo((value) => value + 1)}
                    />
                    <IconButton
                      icon={PortalIcons.right}
                      tone="linen"
                      size={34}
                      label="Month after"
                      disabled={monthsAgo === 0}
                      onPress={() => setMonthsAgo((value) => value - 1)}
                    />
                  </Line>
                }>
                {statement ? (
                  <View>
                    <Fact label="Owed at the start" value={dollars(statement.opening)} />
                    <Fact label="Your share of sales" value={dollars(statement.sales)} />
                    <Fact label="Refunds" value={dollars(statement.refunds)} />
                    <Fact label="Paid to you" value={dollars(statement.payouts)} />
                    <Fact label="Owed at the end" value={dollars(statement.closing)} last />
                  </View>
                ) : null}
                <ClosetButton
                  label="Download statement"
                  kind="navy"
                  compact
                  icon={PortalIcons.download}
                  onPress={() => void downloadStatement()}
                />
              </PortalCard>
            </Column>
          </Columns>
        </>
      ) : null}
    </PortalPage>
  );
}
