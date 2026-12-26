import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Hook } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';

export type ClosetteTab = 'home' | 'closet' | 'muse' | 'shop' | 'profile';

const tabs = [
  { key: 'home', label: 'Home', ios: 'house', android: 'home' },
  { key: 'closet', label: 'Closet', ios: 'hanger', android: 'checkroom' },
  { key: 'muse', label: 'Muse', ios: 'sparkles', android: 'auto_awesome' },
  { key: 'shop', label: 'Shop', ios: 'bag', android: 'shopping_bag' },
  { key: 'profile', label: 'Profile', ios: 'person', android: 'person' },
] as const;

interface ClosetteBottomNavProps {
  activeTab: ClosetteTab;
  onTabPress: (tab: ClosetteTab) => void;
}

/** The tabs hang from a brass rail. The hook sits over the open one. */
export default function ClosetteBottomNav({ activeTab, onTabPress }: ClosetteBottomNavProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom - 8, 10) }]}>
      <View pointerEvents="none" style={styles.rail} />
      {tabs.map((tab) => {
        const active = tab.key === activeTab;
        const color = active ? Closet.brassLight : Closet.muted;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: active }}
            onPress={() => onTabPress(tab.key)}
            style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
            {active ? (
              <View pointerEvents="none" style={styles.hook}>
                <Hook size={26} />
              </View>
            ) : (
              <View pointerEvents="none" style={styles.wire} />
            )}
            <SymbolView
              name={{ ios: tab.ios, android: tab.android, web: tab.android }}
              tintColor={color}
              size={23}
              style={styles.icon}
            />
            <Text style={[styles.label, { color }]} numberOfLines={1}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    left: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    paddingTop: 9,
    paddingHorizontal: 10,
    backgroundColor: Closet.night,
  },
  rail: { position: 'absolute', top: 9, right: 0, left: 0, height: 5, ...Surface.metal },
  tab: { flex: 1, maxWidth: 110, alignItems: 'center', paddingTop: 21, gap: 3, minHeight: 64 },
  hook: { position: 'absolute', top: -8, zIndex: 2 },
  wire: { position: 'absolute', top: 5, width: 2, height: 12, backgroundColor: Closet.brass },
  icon: { width: 23, height: 23 },
  label: { ...Type.tiny },
  pressed: { opacity: 0.72 },
});
