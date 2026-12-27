import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { ClosetButton, IconButton, Icons } from '@/components/closet';
import { fetchOrder, formatCurrency, orderName, type OrderWithDetails } from '@/features/orders/ordersApi';
import { supabase } from '@/lib/supabase';
import type { OrderAlertRow } from '@/lib/database.types';
import { Notice } from '@/features/portal/ui';

type Alert = { kind: OrderAlertRow['kind']; order: OrderWithDetails };

/**
 * Shows one alert when an order is paid, cancelled, returned or has a problem.
 * The database writes each alert once, so an unpaid checkout shows nothing.
 */
export function useOrderAlerts(scope: string | 'admin' | null, onOrdersChange: () => void) {
  const [latest, setLatest] = useState<Alert | null>(null);

  useEffect(() => {
    if (!scope) return;
    let open = true;
    const channel = supabase
      .channel(`order-alerts-${scope}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'order_alerts' },
        (payload) => {
          const row = payload.new as OrderAlertRow;
          if (scope !== 'admin' && row.brand_id !== scope) return;
          onOrdersChange();
          void fetchOrder(row.order_id)
            .then((order) => {
              if (open && order) setLatest({ kind: row.kind, order });
            })
            .catch(() => undefined);
        },
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_orders' }, onOrdersChange)
      .subscribe();
    return () => {
      open = false;
      void supabase.removeChannel(channel);
    };
  }, [scope, onOrdersChange]);

  const dismiss = useCallback(() => setLatest(null), []);
  return { latest, dismiss };
}

function alertTitle({ kind, order }: Alert): string {
  const total = formatCurrency(order.totalAmount);
  if (kind === 'new') return `New paid order from ${order.customerName} (${total})`;
  if (kind === 'cancelled') return `Order cancelled: ${order.customerName} (${total})`;
  if (kind === 'returned') return `Order returned: ${order.customerName} (${total})`;
  return `${order.customerName} reported a problem (${total})`;
}

export function OrderAlertBanner({
  alert,
  href,
  onClose,
}: {
  alert: Alert | null;
  href: '/admin/orders' | '/brand/orders';
  onClose: () => void;
}) {
  const router = useRouter();
  if (!alert) return null;
  const detail =
    alert.kind === 'problem' && alert.order.problemNote
      ? alert.order.problemNote
      : `${alert.order.quantity} × ${orderName(alert.order)}, ${alert.order.customerPhone}, ${alert.order.customerLocation}`;
  return (
    <View style={styles.wrap}>
      <Notice title={alertTitle(alert)} body={detail}>
        <ClosetButton
          label="View order"
          compact
          onPress={() => {
            onClose();
            router.navigate(href);
          }}
        />
        <IconButton icon={Icons.close} label="Dismiss" onPress={onClose} />
      </Notice>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingTop: 18, paddingHorizontal: 24 },
});
