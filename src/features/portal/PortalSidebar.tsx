import { Pressable, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';

import { Colors, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';

export type PortalTabHref =
  | '/admin/brands'
  | '/admin/users'
  | '/admin/profile'
  | '/brand/dashboard'
  | '/brand/catalog'
  | '/brand/collections'
  | '/brand/analytics'
  | '/brand/profile';

export function PortalSidebar({
  tabs,
}: {
  tabs: { href: PortalTabHref; label: string }[];
}) {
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
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  rowActive: { backgroundColor: Colors.light.navySoft },
  label: { fontFamily: Typeface.body, fontSize: 15, color: Colors.light.onPrimaryMuted },
  labelActive: { fontFamily: Typeface.bodyStrong, color: Colors.light.onPrimary },
});
