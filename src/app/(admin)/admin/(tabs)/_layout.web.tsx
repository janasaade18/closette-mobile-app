import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Slot, useRouter } from 'expo-router';

import { RoleTabs } from '@/components/RoleTabs';
import { Colors, Typeface } from '@/constants/theme';
import {
  fetchUnreadAdminOrderCount,
  formatCurrency,
} from '@/features/orders/ordersApi';
import { PortalSidebar, type PortalTabItem } from '@/features/portal/PortalSidebar';
import { PORTAL_MAX_WIDTH, usePortalLayout } from '@/features/portal/useLayout';
import { supabase } from '@/lib/supabase';

type OrderAlert = {
  id: string;
  kind: 'new' | 'cancelled';
  customerName: string;
  customerPhone: string;
  customerLocation: string;
  quantity: number;
  totalAmount: number;
};

export default function AdminTabsLayout() {
  const { isWide } = usePortalLayout();
  const router = useRouter();
  const [unreadOrders, setUnreadOrders] = useState(0);
  const [latestAlert, setLatestAlert] = useState<OrderAlert | null>(null);

  const refreshUnread = useCallback(() => {
    void fetchUnreadAdminOrderCount()
      .then((count) => setUnreadOrders(count))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshUnread();
    const channel = supabase
      .channel('admin-order-notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'product_orders' },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          if (row) {
            setLatestAlert({
              id: String(row.id ?? ''),
              kind: 'new',
              customerName: String(row.customer_name ?? 'A customer'),
              customerPhone: String(row.customer_phone ?? ''),
              customerLocation: String(row.customer_location ?? ''),
              quantity: Number(row.quantity ?? 1),
              totalAmount: Number(row.total_amount ?? 0),
            });
          }
          refreshUnread();
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'product_orders' },
        (payload) => {
          const row = payload.new as Record<string, unknown> | undefined;
          const prev = payload.old as Record<string, unknown> | undefined;
          if (row && row.status === 'cancelled' && prev?.status !== 'cancelled') {
            setLatestAlert({
              id: String(row.id ?? ''),
              kind: 'cancelled',
              customerName: String(row.customer_name ?? 'A customer'),
              customerPhone: String(row.customer_phone ?? ''),
              customerLocation: String(row.customer_location ?? ''),
              quantity: Number(row.quantity ?? 1),
              totalAmount: Number(row.total_amount ?? 0),
            });
          }
          refreshUnread();
        },
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'product_orders' },
        () => refreshUnread(),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshUnread]);

  const tabs: PortalTabItem[] = useMemo(
    () => [
      { href: '/admin/dashboard', label: 'Dashboard' },
      { href: '/admin/orders', label: 'Orders', badge: unreadOrders },
      { href: '/admin/applications', label: 'Applications' },
      { href: '/admin/products', label: 'Products' },
      { href: '/admin/brands', label: 'Brands' },
      { href: '/admin/users', label: 'Users' },
      { href: '/admin/tryon', label: 'Try-on' },
      { href: '/admin/activity', label: 'Activity' },
      { href: '/admin/profile', label: 'Profile' },
    ],
    [unreadOrders],
  );

  const alertBanner = latestAlert ? (
    <View
      style={[
        styles.alertBanner,
        latestAlert.kind === 'cancelled' && styles.alertBannerCancelled,
      ]}>
      <View style={styles.alertCopy}>
        <Text style={styles.alertTitle}>
          {latestAlert.kind === 'cancelled'
            ? `Order cancelled by ${latestAlert.customerName} (${formatCurrency(latestAlert.totalAmount)})`
            : `New order from ${latestAlert.customerName} (${formatCurrency(latestAlert.totalAmount)})`}
        </Text>
        <Text style={styles.alertMeta} numberOfLines={1}>
          Qty {latestAlert.quantity} · {latestAlert.customerPhone} · {latestAlert.customerLocation}
        </Text>
      </View>
      <View style={styles.alertActions}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setLatestAlert(null);
            router.navigate('/admin/orders');
          }}
          style={styles.alertButton}>
          <Text style={styles.alertButtonText}>View order</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setLatestAlert(null)}
          style={styles.alertDismiss}>
          <Text style={styles.alertDismissText}>Dismiss</Text>
        </Pressable>
      </View>
    </View>
  ) : null;

  if (isWide) {
    return (
      <View style={styles.wide}>
        <PortalSidebar tabs={tabs} />
        <View style={styles.main}>
          <View style={styles.content}>
            {alertBanner}
            <Slot />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.narrow}>
        {alertBanner}
        <Slot />
      </View>
      <RoleTabs tabs={tabs} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.light.canvas },
  wide: { flex: 1, flexDirection: 'row', backgroundColor: Colors.light.canvas },
  main: { flex: 1, alignItems: 'center' },
  content: { flex: 1, width: '100%', maxWidth: PORTAL_MAX_WIDTH, paddingHorizontal: 32 },
  narrow: { flex: 1, paddingBottom: 96 },
  alertBanner: {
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
  alertBannerCancelled: {
    backgroundColor: '#912018',
  },
  alertCopy: { flex: 1, minWidth: 220, gap: 2 },
  alertTitle: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#FFFFFF' },
  alertMeta: { fontFamily: Typeface.body, fontSize: 12, color: '#D3E1F0' },
  alertActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  alertButton: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  alertButtonText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#12263F' },
  alertDismiss: { paddingHorizontal: 8, paddingVertical: 7 },
  alertDismissText: { fontFamily: Typeface.body, fontSize: 12, color: '#D3E1F0' },
});
