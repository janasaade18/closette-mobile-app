import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Colors, Typeface } from '@/constants/theme';
import type { PortalTabItem } from '@/features/portal/PortalSidebar';

export function RoleTabs({
  tabs,
}: {
  tabs: PortalTabItem[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.positioner, { bottom: Math.max(insets.bottom + 8, 20) }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.barScroll}
        contentContainerStyle={styles.bar}>
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Pressable
              key={tab.href}
              accessibilityRole="button"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected: active }}
              onPress={() => router.navigate(tab.href)}
              style={styles.tab}>
              <Text style={[styles.label, active && styles.active]}>{tab.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  positioner: { position: 'absolute', left: 18, right: 18, alignItems: 'center' },
  barScroll: {
    width: '100%',
    maxWidth: 640,
    borderRadius: 32,
    backgroundColor: Colors.light.primary,
  },
  bar: {
    minWidth: '100%',
    minHeight: 60,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  tab: { paddingHorizontal: 12, paddingVertical: 10 },
  label: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.onPrimaryMuted },
  active: { fontFamily: Typeface.bodyStrong, color: Colors.light.onPrimary },
});
