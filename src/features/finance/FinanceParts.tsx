import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PageGutter, Colors, Typeface } from '@/constants/theme';
import type { PayoutRow } from '@/lib/database.types';

import { dollars, METHOD_LABELS, MONEY_STATUS_LABELS, type FinanceOrder, type MoneyStatus } from './financeApi';
import { sizeLabel } from '@/features/shop/sizeLabel';

export function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View style={parts.tile}>
      <Text style={parts.tileLabel}>{label}</Text>
      <Text style={parts.tileValue}>{value}</Text>
      {note ? <Text style={parts.tileNote}>{note}</Text> : null}
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[parts.chip, active && parts.chipActive]}>
      <Text style={[parts.chipText, active && parts.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  tone = 'plain',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  tone?: 'main' | 'plain' | 'danger';
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        parts.button,
        tone === 'main' && parts.buttonMain,
        tone === 'danger' && parts.buttonDanger,
        disabled && parts.disabled,
      ]}>
      <Text
        style={[
          parts.buttonText,
          tone === 'main' && parts.buttonTextMain,
          tone === 'danger' && parts.buttonTextDanger,
        ]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function Panel({ title, meta, children }: { title: string; meta?: string; children: ReactNode }) {
  return (
    <View style={parts.panel}>
      <View>
        <Text style={parts.panelTitle}>{title}</Text>
        {meta ? <Text style={parts.muted}>{meta}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const STATUS_COLORS: Record<MoneyStatus, { bg: string; fg: string }> = {
  pending: { bg: '#E0F2FE', fg: '#026AA2' },
  on_hold: { bg: '#FEF0C7', fg: '#B54708' },
  ready: { bg: '#ECFDF3', fg: '#067647' },
  paid_out: { bg: '#EEF2F6', fg: '#364152' },
  refunded: { bg: '#FEE4E2', fg: '#B42318' },
  owes_closette: { bg: '#FEE4E2', fg: '#B42318' },
};

const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

export function OrdersTable({ orders, showBrand }: { orders: FinanceOrder[]; showBrand: boolean }) {
  if (!orders.length) return <Text style={parts.muted}>No paid orders in this period.</Text>;
  return (
    <ScrollView horizontal contentContainerStyle={parts.tableWrap}>
      <View style={parts.table}>
        <View style={parts.row}>
          <Text style={[parts.th, parts.day]}>Paid on</Text>
          <Text style={[parts.th, parts.wide]}>Product</Text>
          <Text style={[parts.th, parts.num]}>Price</Text>
          <Text style={[parts.th, parts.num]}>Commission</Text>
          <Text style={[parts.th, parts.num]}>{showBrand ? 'Brand share' : 'Your share'}</Text>
          <Text style={[parts.th, parts.status]}>Status</Text>
        </View>
        {orders.map((order) => {
          const color = STATUS_COLORS[order.status];
          return (
            <View key={order.id} style={[parts.row, parts.rowLine]}>
              <Text style={[parts.td, parts.day]}>{formatDay(order.paidAt)}</Text>
              <View style={parts.wide}>
                <Text style={parts.tdStrong} numberOfLines={1}>
                  {order.productName}
                </Text>
                <Text style={parts.muted} numberOfLines={1}>
                  {[
                    showBrand ? order.brandName : null,
                    order.size ? `Size ${sizeLabel(order.size)}` : null,
                    `Qty ${order.quantity}`,
                    order.source,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Text style={[parts.td, parts.num]}>{dollars(order.total)}</Text>
              <Text style={[parts.td, parts.num]}>
                {dollars(order.commission)} ({order.rate}%)
              </Text>
              <Text style={[parts.tdStrong, parts.num]}>{dollars(order.brandShare)}</Text>
              <View style={parts.status}>
                <View style={[parts.pill, { backgroundColor: color.bg }]}>
                  <Text style={[parts.pillText, { color: color.fg }]}>
                    {order.hasProblem ? 'On hold: problem' : MONEY_STATUS_LABELS[order.status]}
                  </Text>
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

export function PayoutsList({ payouts, showBrand }: { payouts: PayoutRow[]; showBrand: boolean }) {
  if (!payouts.length) return <Text style={parts.muted}>No payouts yet.</Text>;
  return (
    <View>
      {payouts.map((payout, index) => (
        <View key={payout.id} style={[parts.payout, index > 0 && parts.rowLine]}>
          <View style={parts.payoutCopy}>
            <Text style={parts.tdStrong}>
              {showBrand ? `${payout.brand_name} · ` : ''}
              {METHOD_LABELS[payout.method]}
            </Text>
            <Text style={parts.muted}>
              {[
                payout.paid_on ? formatDay(`${payout.paid_on}T12:00:00`) : null,
                payout.reference,
                payout.reversed_cents ? `${dollars(Number(payout.reversed_cents))} taken back` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <Text style={parts.tdStrong}>{dollars(Number(payout.amount_cents))}</Text>
        </View>
      ))}
    </View>
  );
}

export const parts = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  content: { paddingVertical: 20, paddingHorizontal: PageGutter, gap: 16, paddingBottom: 80 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    flex: 1,
    minWidth: 160,
    padding: 16,
    borderRadius: 18,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 4,
  },
  tileLabel: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  tileValue: { fontFamily: Typeface.display, fontSize: 26, color: Colors.light.primary },
  tileNote: { fontFamily: Typeface.body, fontSize: 12, lineHeight: 17, color: Colors.light.textSecondary },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  chipActive: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  chipText: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.primary },
  chipTextActive: { fontFamily: Typeface.bodyStrong, color: Colors.light.onPrimary },
  button: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
  },
  buttonMain: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  buttonDanger: { backgroundColor: '#FEF3F2', borderColor: '#FDA29B' },
  buttonText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  buttonTextMain: { color: Colors.light.onPrimary },
  buttonTextDanger: { color: '#B42318' },
  disabled: { opacity: 0.5 },
  panel: {
    padding: 18,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 14,
  },
  panelTitle: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  muted: { fontFamily: Typeface.body, fontSize: 13, lineHeight: 19, color: Colors.light.textSecondary },
  error: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#B42318' },
  good: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#067647' },
  testNote: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B54708' },
  input: {
    height: 42,
    minWidth: 120,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
    paddingHorizontal: 12,
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.primary,
  },
  smallInput: { minWidth: 0, width: 64, textAlign: 'center' },
  tableWrap: { flexGrow: 1 },
  table: { flex: 1, minWidth: 820 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowLine: { borderTopWidth: 1, borderTopColor: Colors.light.border },
  th: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.textSecondary },
  td: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.primary },
  tdStrong: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  day: { width: 104 },
  wide: { flex: 1, minWidth: 180 },
  num: { width: 118, textAlign: 'right' },
  status: { width: 172, alignItems: 'flex-start' },
  pill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 11 },
  pillText: { fontFamily: Typeface.bodyStrong, fontSize: 12 },
  payout: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 10 },
  payoutCopy: { flex: 1, minWidth: 0 },
});
