import { Fragment } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ClosetButton } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import { OutfitSheet } from '@/features/calendar/components/SheetKit';
import { formatCurrency, orderName } from '@/features/orders/ordersApi';
import type { Receipt } from '@/features/orders/receipt';
import type { PaymentStatus } from '@/lib/database.types';

const REFUND_TEXT: Partial<Record<PaymentStatus, string>> = {
  refunding: 'Refund on its way',
  refund_failed: 'Refund delayed',
  refunded: 'Refunded',
};

const money = (cents: number) => formatCurrency(cents / 100);

function paidText(iso: string): string {
  const date = new Date(iso);
  const day = date.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  return `${day}, ${date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}`;
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

export function ReceiptSheet({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  const { orders, totalCents, refundedCents } = receipt;
  const customer = orders[0];
  return (
    <OutfitSheet title="Receipt" onClose={onClose}>
      <View style={styles.page}>
        <View style={styles.head}>
          <Text style={styles.total}>{money(totalCents)}</Text>
          <Text style={styles.muted}>Paid {paidText(receipt.paidAt)}</Text>
        </View>

        <View style={styles.block}>
          {orders.map((order, index) => (
            <Fragment key={order.id}>
              {order.brandName !== orders[index - 1]?.brandName ? (
                <Text style={[styles.brand, index > 0 && styles.nextBrand]}>{order.brandName}</Text>
              ) : null}
              <View style={styles.row}>
                <View style={styles.item}>
                  <Text style={styles.itemName}>{orderName(order)}</Text>
                  <Text style={styles.muted}>
                    {[
                      order.quantity > 1 ? `${order.quantity} × ${formatCurrency(order.unitPrice)}` : null,
                      REFUND_TEXT[order.paymentStatus],
                    ]
                      .filter(Boolean)
                      .join(', ') || 'Qty 1'}
                  </Text>
                </View>
                <Text style={styles.rowValue}>{formatCurrency(order.totalAmount)}</Text>
              </View>
            </Fragment>
          ))}
        </View>

        <View style={styles.block}>
          <Row label="Total paid" value={money(totalCents)} strong />
          {refundedCents > 0 ? (
            <>
              <Row label="Refunded" value={`−${money(refundedCents)}`} />
              <Row label="Total after refunds" value={money(totalCents - refundedCents)} strong />
            </>
          ) : null}
        </View>

        <View style={styles.block}>
          <Row label="Receipt number" value={receipt.number} />
          <Row label="Paid with" value="Card, through Stripe" />
          <Row label="Name" value={customer.customerName} />
          <Row label="Delivery address" value={customer.customerLocation} />
        </View>

        <Text style={styles.testNote}>Test payment, no real money</Text>
        <ClosetButton label="Done" kind="navy" onPress={onClose} />
      </View>
    </OutfitSheet>
  );
}

const styles = StyleSheet.create({
  page: { gap: 18 },
  head: { alignItems: 'center', gap: 4, paddingBottom: 6 },
  total: { ...Type.display, fontSize: 46, lineHeight: 56, color: Closet.ink },
  muted: { ...Type.small, color: Closet.mutedInk },
  block: { gap: 12, paddingTop: 18, borderTopWidth: 1, borderColor: Closet.linen },
  brand: { ...Type.smallBold, color: Closet.brassInk },
  nextBrand: { marginTop: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  item: { flex: 1, gap: 2, minWidth: 0 },
  itemName: { ...Type.label, color: Closet.ink },
  rowLabel: { ...Type.body, color: Closet.mutedInk },
  rowValue: { flexShrink: 1, textAlign: 'right', ...Type.body, color: Closet.ink },
  strong: { ...Type.label, color: Closet.ink },
  testNote: { textAlign: 'center', ...Type.small, color: Closet.mutedInk },
});
