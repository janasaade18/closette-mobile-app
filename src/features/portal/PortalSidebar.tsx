import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';

import { Colors, Typeface } from '@/constants/theme';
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

export function PortalSidebar({ tabs }: { tabs: PortalTabItem[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut } = useAuth();

  return (
    <View style={styles.sidebar}>
      <Text style={styles.wordmark}>Closette</Text>
      <View style={styles.tabs}>
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Pressable
              key={tab.href}
              accessibilityRole="button"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: active }}
              onPress={() => router.navigate(tab.href)}
              style={[styles.row, active && styles.rowActive]}>
              <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
                {tab.label}
              </Text>
              {tab.badge && tab.badge > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{tab.badge > 99 ? '99+' : tab.badge}</Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign out"
        onPress={() => {
          void signOut().then(() => router.replace('/'));
        }}
        style={styles.row}>
        <Text style={styles.label}>Sign out</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 240,
    height: '100%',
    backgroundColor: Colors.light.primary,
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 20,
  },
  wordmark: {
    fontFamily: Typeface.display,
    fontSize: 28,
    color: Colors.light.onPrimary,
    marginBottom: 28,
    paddingHorizontal: 12,
  },
  tabs: { flex: 1, gap: 6 },
  row: {
    minHeight: 44,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    gap: 8,
  },
  rowActive: { backgroundColor: Colors.light.navySoft },
  label: { fontFamily: Typeface.body, fontSize: 15, color: Colors.light.onPrimaryMuted, flex: 1 },
  labelActive: { fontFamily: Typeface.bodyStrong, color: Colors.light.onPrimary },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E15241',
  },
  badgeText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: '#FFFFFF' },
});
