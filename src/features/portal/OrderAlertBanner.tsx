import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Typeface } from '@/constants/theme';
import { fetchOrder, formatCurrency, orderName, type OrderWithDetails } from '@/features/orders/ordersApi';
import { supabase } from '@/lib/supabase';
import type { OrderAlertRow } from '@/lib/database.types';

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
  return (
    <View style={[styles.banner, alert.kind !== 'new' && styles.bannerRed]}>
      <View style={styles.copy}>
        <Text style={styles.title}>{alertTitle(alert)}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {alert.kind === 'problem' && alert.order.problemNote
            ? alert.order.problemNote
            : `${alert.order.quantity} × ${orderName(alert.order)} · ${alert.order.customerPhone} · ${alert.order.customerLocation}`}
        </Text>
      </View>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onClose();
            router.navigate(href);
          }}
          style={styles.button}>
          <Text style={styles.buttonText}>View order</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onClose} style={styles.dismiss}>
          <Text style={styles.dismissText}>Dismiss</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    marginTop: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: '#12263F',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  bannerRed: { backgroundColor: '#912018' },
  copy: { flex: 1, minWidth: 220, gap: 2 },
  title: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#FFFFFF' },
  meta: { fontFamily: Typeface.body, fontSize: 12, color: '#D3E1F0' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  button: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 12, backgroundColor: '#FFFFFF' },
  buttonText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#12263F' },
  dismiss: { paddingHorizontal: 8, paddingVertical: 7 },
  dismissText: { fontFamily: Typeface.body, fontSize: 12, color: '#D3E1F0' },
});
