import { usePathname, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Hook, Wordmark, type ClosetIcon } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';

export type PortalTabHref =
  | '/admin/dashboard'
  | '/admin/orders'
  | '/admin/finance'
  | '/admin/applications'
  | '/admin/products'
  | '/admin/brands'
  | '/admin/users'
  | '/admin/tryon'
  | '/admin/activity'
  | '/admin/profile'
  | '/brand/dashboard'
  | '/brand/orders'
  | '/brand/finance'
  | '/brand/catalog'
  | '/brand/collections'
  | '/brand/analytics'
  | '/brand/profile';

export type PortalTabItem = {
  href: PortalTabHref;
  label: string;
  badge?: number;
};

const ICONS: Record<string, ClosetIcon> = {
  dashboard: { ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' },
  orders: { ios: 'shippingbox', android: 'package_2', web: 'package_2' },
  finance: { ios: 'banknote', android: 'payments', web: 'payments' },
  applications: { ios: 'person.crop.rectangle', android: 'assignment_ind', web: 'assignment_ind' },
  products: { ios: 'hanger', android: 'checkroom', web: 'checkroom' },
  catalog: { ios: 'hanger', android: 'checkroom', web: 'checkroom' },
  brands: { ios: 'storefront', android: 'storefront', web: 'storefront' },
  users: { ios: 'person.2', android: 'group', web: 'group' },
  tryon: { ios: 'figure.stand', android: 'accessibility_new', web: 'accessibility_new' },
  activity: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  collections: { ios: 'rectangle.stack', android: 'view_carousel', web: 'view_carousel' },
  analytics: { ios: 'chart.line.uptrend.xyaxis', android: 'monitoring', web: 'monitoring' },
  profile: { ios: 'person', android: 'person', web: 'person' },
};
const LOG_OUT: ClosetIcon = { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' };

/** Pages that belong to a menu item but live at another address. */
const INSIDE: Partial<Record<PortalTabHref, string[]>> = {
  '/admin/applications': ['/admin/application/'],
  '/admin/brands': ['/admin/brand/'],
  '/admin/users': ['/admin/user/'],
  '/brand/catalog': ['/brand/product/', '/brand/import'],
  '/brand/profile': ['/brand/preview'],
};

export function tabIcon(href: PortalTabHref): ClosetIcon {
  return ICONS[href.split('/')[2]] ?? ICONS.dashboard;
}

export function isTabActive(href: PortalTabHref, pathname: string): boolean {
  return (
    pathname === href ||
    pathname.startsWith(`${href}/`) ||
    (INSIDE[href] ?? []).some((start) => pathname.startsWith(start))
  );
}

const ROW = 46;

/** The menu hangs from a brass rail. The hook sits at the open page. */
export function PortalSidebar({ tabs }: { tabs: PortalTabItem[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut, isAdmin, profile } = useAuth();
  const active = tabs.findIndex((tab) => isTabActive(tab.href, pathname));

  return (
    <View style={styles.sidebar}>
      <View style={styles.top}>
        <Wordmark size={28} />
        <Text style={styles.who} numberOfLines={1}>
          {isAdmin ? 'Closette team' : (profile?.display_name ?? 'Partner brand')}
        </Text>
      </View>
      <View style={styles.menu}>
        <View pointerEvents="none" style={styles.rail} />
        {active >= 0 ? (
          <View pointerEvents="none" style={[styles.hook, { top: active * ROW + ROW / 2 - 12 }]}>
            <Hook size={24} />
          </View>
        ) : null}
        {tabs.map((tab, index) => {
          const on = index === active;
          return (
            <Pressable
              key={tab.href}
              accessibilityRole="button"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: on }}
              onPress={() => router.navigate(tab.href)}
              style={styles.slot}>
              <View style={[styles.row, on && styles.rowOn]}>
                <SymbolView name={tabIcon(tab.href)} size={19} tintColor={on ? Closet.brassLight : Closet.muted} />
                <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1}>
                  {tab.label}
                </Text>
                {tab.badge && tab.badge > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{tab.badge > 99 ? '99+' : tab.badge}</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Log out"
        onPress={() => {
          void signOut().then(() => router.replace('/'));
        }}
        style={styles.logOut}>
        <SymbolView name={LOG_OUT} size={18} tintColor={Closet.muted} />
        <Text style={styles.label}>Log out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: { width: 248, height: '100%', paddingTop: 32, paddingBottom: 22, ...Surface.room },
  top: { paddingHorizontal: 30, marginBottom: 22 },
  who: { ...Type.small, color: Closet.muted },
  menu: { flexGrow: 1 },
  rail: {
    position: 'absolute',
    top: 0,
    left: 16,
    width: 4,
    height: '100%',
    maxHeight: 460,
    borderRadius: 2,
    backgroundColor: Closet.brass,
    backgroundImage: 'linear-gradient(180deg, #F1D9A6 0%, #C79A52 40%, #6E4E1E 100%)',
  },
  hook: { position: 'absolute', left: 6, zIndex: 1 },
  slot: { height: ROW, justifyContent: 'center', paddingLeft: 36, paddingRight: 16 },
  row: {
    height: 40,
    borderRadius: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  rowOn: { backgroundColor: Closet.edge },
  label: { flex: 1, ...Type.label, color: Closet.muted },
  labelOn: { color: Closet.ivory },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    ...Surface.brass,
  },
  badgeText: { ...Type.tiny, color: Closet.ink },
  logOut: { height: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 30 },
});
