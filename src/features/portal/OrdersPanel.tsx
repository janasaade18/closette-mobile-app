import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ClosetButton, IconButton } from '@/components/closet';
import { Closet } from '@/constants/theme';
import {
  buildWhatsAppOrderUrl,
  formatCurrency,
  openWhatsAppChat,
  PAYMENT_LABELS,
  type OrderWithDetails,
} from '@/features/orders/ordersApi';
import { DataTable, Line, Pill, PortalIcons, portalText, TwoLines, type TableColumn, type Tone } from '@/features/portal/ui';
import { sizeLabel } from '@/features/shop/sizeLabel';
import type { ProductOrderStatus } from '@/lib/database.types';

export const ORDER_STATUS: Record<ProductOrderStatus, { label: string; tone: Tone }> = {
  pending: { label: 'Pending', tone: 'grey' },
  confirmed: { label: 'Confirmed', tone: 'brass' },
  shipped: { label: 'Shipped', tone: 'navy' },
  delivered: { label: 'Delivered', tone: 'olive' },
  cancelled: { label: 'Cancelled', tone: 'rust' },
  returned: { label: 'Returned', tone: 'rust' },
};

const STEPS: ProductOrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered'];

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

/** The orders of a brand, or of every brand for admins. The page decides what may be done with each. */
export function OrdersPanel({
  orders,
  showBrand = false,
  busyId,
  nextStatuses,
  onMove,
  refundLabel,
  onRefund,
  onMarkRead,
}: {
  orders: OrderWithDetails[];
  showBrand?: boolean;
  busyId: string | null;
  /** Statuses this person may move the order to. */
  nextStatuses: (order: OrderWithDetails) => ProductOrderStatus[];
  onMove: (order: OrderWithDetails, status: ProductOrderStatus) => void;
  /** Null when the order can't be refunded. */
  refundLabel: (order: OrderWithDetails) => string | null;
  onRefund: (order: OrderWithDetails) => void;
  /** Admins only. */
  onMarkRead?: (order: OrderWithDetails) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);

  const mainStep = (order: OrderWithDetails) =>
    nextStatuses(order).find((status) => STEPS.indexOf(status) > STEPS.indexOf(order.status));
  const isUnread = (order: OrderWithDetails) => Boolean(onMarkRead) && !order.isReadByAdmin;

  const columns: TableColumn<OrderWithDetails>[] = [
    {
      key: 'product',
      title: 'Product',
      flex: 1.7,
      render: (order) => (
        <TwoLines
          title={order.productName}
          detail={[
            order.size ? `Size ${sizeLabel(order.size)}` : null,
            `${order.quantity} ${order.quantity === 1 ? 'piece' : 'pieces'}`,
          ]
            .filter(Boolean)
            .join(', ')}
          imageUrl={order.productImageUrl}
        />
      ),
    },
    {
      key: 'customer',
      title: 'Customer',
      flex: 1.3,
      render: (order) => <TwoLines title={order.customerName} detail={order.customerLocation} />,
    },
    ...(showBrand
      ? [{ key: 'brand', title: 'Brand', flex: 0.9, render: (order: OrderWithDetails) => order.brandName }]
      : []),
    { key: 'date', title: 'Date', width: 62, render: (order) => shortDate(order.createdAt) },
    { key: 'total', title: 'Total', width: 76, render: (order) => formatCurrency(order.totalAmount) },
    {
      key: 'status',
      title: 'Status',
      width: 128,
      render: (order) => (
        <View style={styles.status}>
          <Line style={styles.pills}>
            {isUnread(order) ? <Pill label="New" tone="navy" /> : null}
            <Pill label={ORDER_STATUS[order.status].label} tone={ORDER_STATUS[order.status].tone} />
          </Line>
          <Text style={portalText.muted}>{PAYMENT_LABELS[order.paymentStatus]}</Text>
        </View>
      ),
    },
    {
      key: 'actions',
      width: 268,
      render: (order) => {
        const busy = busyId === order.id;
        const step = mainStep(order);
        const open = openId === order.id;
        return (
          <Line style={styles.actions}>
            {isUnread(order) ? (
              <ClosetButton
                label="Mark read"
                kind="navy"
                compact
                disabled={busy}
                onPress={() => onMarkRead?.(order)}
                style={styles.button}
              />
            ) : step ? (
              <ClosetButton
                label={`Mark as ${step}`}
                kind="navy"
                compact
                disabled={busy}
                onPress={() => onMove(order, step)}
                style={styles.button}
              />
            ) : null}
            {buildWhatsAppOrderUrl(order) ? (
              <IconButton
                icon={PortalIcons.chat}
                tone="linen"
                label={`Chat on WhatsApp with ${order.customerName}`}
                onPress={() => void openWhatsAppChat(order)}
              />
            ) : null}
            <IconButton
              icon={open ? PortalIcons.up : PortalIcons.down}
              tone="linen"
              label={open ? 'Hide details' : `Details of the order from ${order.customerName}`}
              onPress={() => setOpenId(open ? null : order.id)}
            />
          </Line>
        );
      },
    },
  ];

  return (
    <DataTable
      columns={columns}
      rows={orders}
      keyOf={(order) => order.id}
      more={(order) => {
        const open = openId === order.id;
        const busy = busyId === order.id;
        const refund = refundLabel(order);
        const others = nextStatuses(order);
        const alerts = [
          order.problemStatus === 'open' ? `Problem reported: ${order.problemNote ?? ''}` : null,
          order.refundError ? `Refund: ${order.refundError}` : null,
        ].filter(Boolean);
        if (!open && !alerts.length) return null;
        return (
          <View style={styles.more}>
            {alerts.map((text) => (
              <Text key={text} style={portalText.error}>
                {text}
              </Text>
            ))}
            {open ? (
              <View style={styles.details}>
                <View style={styles.facts}>
                  <Detail label="Phone" value={order.customerPhone} />
                  <Detail label="Deliver to" value={order.customerLocation} />
                  {order.customerEmail ? <Detail label="Email" value={order.customerEmail} /> : null}
                  {order.notes ? <Detail label="Notes" value={order.notes} /> : null}
                  <Detail label="Ordered" value={new Date(order.createdAt).toLocaleString()} />
                  <Detail label="Price" value={`${order.quantity} × ${formatCurrency(order.unitPrice)}`} />
                </View>
                {others.length || refund ? (
                  <Line>
                    {others.map((status) => (
                      <ClosetButton
                        key={status}
                        label={status === 'cancelled' ? 'Cancel order' : `Mark as ${status}`}
                        kind="quiet"
                        compact
                        disabled={busy}
                        onPress={() => onMove(order, status)}
                      />
                    ))}
                    {refund ? (
                      <ClosetButton
                        label={busy ? 'Working…' : refund}
                        kind="dangerInk"
                        compact
                        disabled={busy}
                        onPress={() => onRefund(order)}
                      />
                    ) : null}
                  </Line>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={portalText.muted}>{label}</Text>
      <Text selectable style={portalText.body}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  status: { gap: 3 },
  pills: { gap: 5 },
  actions: { gap: 8 },
  button: { flexGrow: 1, paddingHorizontal: 12 },
  more: { gap: 8, paddingHorizontal: 6, paddingBottom: 14 },
  details: { gap: 16, padding: 18, borderRadius: 14, backgroundColor: Closet.ivory },
  facts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 36, rowGap: 12 },
  fact: { gap: 1 },
});
