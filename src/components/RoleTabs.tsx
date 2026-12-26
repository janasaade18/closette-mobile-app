import { usePathname, useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BrassRail } from '@/components/closet';
import { Closet, Type } from '@/constants/theme';
import { isTabActive, tabIcon, type PortalTabItem } from '@/features/portal/PortalSidebar';

/** The portal menu on a phone browser. */
export function RoleTabs({ tabs }: { tabs: PortalTabItem[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      <BrassRail />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs}>
        {tabs.map((tab) => {
          const on = isTabActive(tab.href, pathname);
          return (
            <Pressable
              key={tab.href}
              accessibilityRole="button"
              accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge} new` : tab.label}
              accessibilityState={{ selected: on }}
              onPress={() => router.navigate(tab.href)}
              style={styles.tab}>
              <SymbolView name={tabIcon(tab.href)} size={22} tintColor={on ? Closet.brassLight : Closet.muted} />
              <Text style={[styles.label, on && styles.labelOn]}>{tab.label}</Text>
              {tab.badge ? <View style={styles.dot} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', right: 0, bottom: 0, left: 0, backgroundColor: Closet.night },
  tabs: { minWidth: '100%', justifyContent: 'space-around', paddingHorizontal: 8 },
  tab: { minWidth: 74, alignItems: 'center', gap: 3, paddingHorizontal: 8, paddingTop: 11, paddingBottom: 5 },
  label: { ...Type.tiny, color: Closet.muted },
  labelOn: { color: Closet.brassLight },
  dot: { position: 'absolute', top: 8, right: 22, width: 8, height: 8, borderRadius: 4, backgroundColor: Closet.brass },
});
