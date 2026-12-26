import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { RoleTabs } from '@/components/RoleTabs';
import { Closet } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { fetchPendingBrandOrderCount, fetchUnreadAdminOrderCount } from '@/features/orders/ordersApi';
import { OrderAlertBanner, useOrderAlerts } from '@/features/portal/OrderAlertBanner';
import { PortalSidebar, type PortalTabItem } from '@/features/portal/PortalSidebar';
import { PORTAL_MAX_WIDTH, usePortalLayout } from '@/features/portal/useLayout';

/**
 * The menu around every admin page. Pages opened on top of a menu page pass
 * `live={false}`, because the page under them already listens for new orders.
 */
export function AdminShell({ live = true, children }: { live?: boolean; children: ReactNode }) {
  const [unreadOrders, setUnreadOrders] = useState(0);

  const refreshUnread = useCallback(() => {
    void fetchUnreadAdminOrderCount()
      .then((count) => setUnreadOrders(count))
      .catch(() => {});
  }, []);

  useEffect(refreshUnread, [refreshUnread]);
  const alert = useOrderAlerts(live ? 'admin' : null, refreshUnread);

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

  return (
    <Shell
      tabs={tabs}
      banner={<OrderAlertBanner alert={alert.latest} href="/admin/orders" onClose={alert.dismiss} />}>
      {children}
    </Shell>
  );
}

/** The same menu for a brand. */
export function BrandShell({ live = true, children }: { live?: boolean; children: ReactNode }) {
  const { brandId } = useAuth();
  const [pendingOrders, setPendingOrders] = useState(0);

  const refreshPending = useCallback(() => {
    if (!brandId) return;
    void fetchPendingBrandOrderCount(brandId)
      .then((count) => setPendingOrders(count))
      .catch(() => {});
  }, [brandId]);

  useEffect(refreshPending, [refreshPending]);
  const alert = useOrderAlerts(live ? (brandId ?? null) : null, refreshPending);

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

  return (
    <Shell
      tabs={tabs}
      banner={<OrderAlertBanner alert={alert.latest} href="/brand/orders" onClose={alert.dismiss} />}>
      {children}
    </Shell>
  );
}

function Shell({ tabs, banner, children }: { tabs: PortalTabItem[]; banner: ReactNode; children: ReactNode }) {
  const { isWide } = usePortalLayout();
  if (isWide) {
    return (
      <View style={styles.wide}>
        <PortalSidebar tabs={tabs} />
        <View style={styles.main}>
          <View style={styles.content}>
            {banner}
            {children}
          </View>
        </View>
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <View style={styles.narrow}>
        {banner}
        {children}
      </View>
      <RoleTabs tabs={tabs} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Closet.ivory },
  wide: { flex: 1, flexDirection: 'row', backgroundColor: Closet.ivory },
  main: { flex: 1, alignItems: 'center' },
  content: { flex: 1, width: '100%', maxWidth: PORTAL_MAX_WIDTH, paddingHorizontal: 16 },
  narrow: { flex: 1, paddingBottom: 72 },
});
