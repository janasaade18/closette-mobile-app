import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Slot } from 'expo-router';

import { RoleTabs } from '@/components/RoleTabs';
import { Colors } from '@/constants/theme';
import { fetchUnreadAdminOrderCount } from '@/features/orders/ordersApi';
import { OrderAlertBanner, useOrderAlerts } from '@/features/portal/OrderAlertBanner';
import { PortalSidebar, type PortalTabItem } from '@/features/portal/PortalSidebar';
import { PORTAL_MAX_WIDTH, usePortalLayout } from '@/features/portal/useLayout';

export default function AdminTabsLayout() {
  const { isWide } = usePortalLayout();
  const [unreadOrders, setUnreadOrders] = useState(0);

  const refreshUnread = useCallback(() => {
    void fetchUnreadAdminOrderCount()
      .then((count) => setUnreadOrders(count))
      .catch(() => {});
  }, []);

  useEffect(refreshUnread, [refreshUnread]);
  const alert = useOrderAlerts('admin', refreshUnread);

  const tabs: PortalTabItem[] = useMemo(
    () => [
      { href: '/admin/dashboard', label: 'Dashboard' },
      { href: '/admin/orders', label: 'Orders', badge: unreadOrders },
      { href: '/admin/finance', label: 'Finance' },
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

  const alertBanner = <OrderAlertBanner alert={alert.latest} href="/admin/orders" onClose={alert.dismiss} />;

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
});
