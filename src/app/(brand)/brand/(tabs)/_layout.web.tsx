import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Slot } from 'expo-router';

import { RoleTabs } from '@/components/RoleTabs';
import { Colors } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { fetchPendingBrandOrderCount } from '@/features/orders/ordersApi';
import { OrderAlertBanner, useOrderAlerts } from '@/features/portal/OrderAlertBanner';
import { PortalSidebar, type PortalTabItem } from '@/features/portal/PortalSidebar';
import { PORTAL_MAX_WIDTH, usePortalLayout } from '@/features/portal/useLayout';

export default function BrandTabsLayout() {
  const { isWide } = usePortalLayout();
  const { brandId } = useAuth();
  const [pendingOrders, setPendingOrders] = useState(0);

  const refreshPending = useCallback(() => {
    if (!brandId) return;
    void fetchPendingBrandOrderCount(brandId)
      .then((count) => setPendingOrders(count))
      .catch(() => {});
  }, [brandId]);

  useEffect(refreshPending, [refreshPending]);
  const alert = useOrderAlerts(brandId ?? null, refreshPending);

  const tabs: PortalTabItem[] = useMemo(
    () => [
      { href: '/brand/dashboard', label: 'Dashboard' },
      { href: '/brand/orders', label: 'Orders', badge: pendingOrders },
      { href: '/brand/finance', label: 'Finance' },
      { href: '/brand/catalog', label: 'Catalog' },
      { href: '/brand/collections', label: 'Collections' },
      { href: '/brand/analytics', label: 'Analytics' },
      { href: '/brand/profile', label: 'Profile' },
    ],
    [pendingOrders],
  );

  const alertBanner = <OrderAlertBanner alert={alert.latest} href="/brand/orders" onClose={alert.dismiss} />;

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
