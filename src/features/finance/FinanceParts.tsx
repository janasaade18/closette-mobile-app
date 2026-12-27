import { Text } from 'react-native';

import { sizeLabel } from '@/features/shop/sizeLabel';
import { DataTable, Fact, Pill, portalText, TwoLines, type TableColumn, type Tone } from '@/features/portal/ui';
import type { PayoutRow } from '@/lib/database.types';

import { dollars, METHOD_LABELS, MONEY_STATUS_LABELS, type FinanceOrder, type MoneyStatus } from './financeApi';

const STATUS_TONES: Record<MoneyStatus, Tone> = {
  pending: 'grey',
  on_hold: 'brass',
  ready: 'navy',
  paid_out: 'olive',
  refunded: 'rust',
  owes_closette: 'rust',
};

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function OrdersTable({ orders, showBrand }: { orders: FinanceOrder[]; showBrand: boolean }) {
  if (!orders.length) return <Text style={portalText.muted}>No paid orders in this period.</Text>;
  const columns: TableColumn<FinanceOrder>[] = [
    {
      key: 'product',
      title: 'Product',
      render: (order) => (
        <TwoLines
          title={order.productName}
          detail={[
            showBrand ? order.brandName : null,
            order.size ? `Size ${sizeLabel(order.size)}` : null,
            `${order.quantity} ${order.quantity === 1 ? 'piece' : 'pieces'}`,
            order.source,
          ]
            .filter(Boolean)
            .join(', ')}
        />
      ),
    },
    { key: 'day', title: 'Paid on', width: 96, render: (order) => formatDay(order.paidAt) },
    { key: 'price', title: 'Price', width: 72, render: (order) => dollars(order.total) },
    {
      key: 'commission',
      title: 'Commission',
      width: 104,
      render: (order) => `${dollars(order.commission)} (${order.rate}%)`,
    },
    {
      key: 'share',
      title: showBrand ? 'Brand share' : 'Your share',
      width: 80,
      render: (order) => <Text style={portalText.strong}>{dollars(order.brandShare)}</Text>,
    },
    {
      key: 'status',
      title: 'Status',
      width: 146,
      render: (order) => (
        <Pill
          label={order.hasProblem ? 'On hold: problem' : MONEY_STATUS_LABELS[order.status]}
          tone={order.hasProblem ? 'rust' : STATUS_TONES[order.status]}
        />
      ),
    },
  ];
  return <DataTable columns={columns} rows={orders} keyOf={(order) => order.id} />;
}

export function PayoutsList({ payouts, showBrand }: { payouts: PayoutRow[]; showBrand: boolean }) {
  if (!payouts.length) return <Text style={portalText.muted}>No payouts yet.</Text>;
  return (
    <>
      {payouts.map((payout, index) => (
        <Fact
          key={payout.id}
          last={index === payouts.length - 1}
          label={[
            showBrand ? payout.brand_name : null,
            payout.paid_on ? formatDay(`${payout.paid_on}T12:00:00`) : null,
            METHOD_LABELS[payout.method],
            payout.reference,
            payout.reversed_cents ? `${dollars(Number(payout.reversed_cents))} taken back` : null,
          ]
            .filter(Boolean)
            .join(', ')}
          value={dollars(Number(payout.amount_cents))}
        />
      ))}
    </>
  );
}
