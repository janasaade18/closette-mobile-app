import { Slot } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { RoleTabs } from '@/components/RoleTabs';
import { Colors } from '@/constants/theme';
import { PortalSidebar } from '@/features/portal/PortalSidebar';
import { PORTAL_MAX_WIDTH, usePortalLayout } from '@/features/portal/useLayout';

const TABS = [
  { href: '/brand/dashboard' as const, label: 'Dashboard' },
  { href: '/brand/catalog' as const, label: 'Catalog' },
  { href: '/brand/collections' as const, label: 'Collections' },
  { href: '/brand/analytics' as const, label: 'Analytics' },
  { href: '/brand/profile' as const, label: 'Profile' },
];

export default function BrandTabsLayout() {
  const { isWide } = usePortalLayout();

  if (isWide) {
    return (
      <View style={styles.wide}>
        <PortalSidebar tabs={TABS} />
        <View style={styles.main}>
          <View style={styles.content}>
            <Slot />
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <View style={styles.narrow}>
        <Slot />
      </View>
      <RoleTabs tabs={TABS} />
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
