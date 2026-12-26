import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Closet, Type } from '@/constants/theme';

import type { SizeFit } from '../sizeFit';

export function SizeFitLabel({
  fit,
  style,
}: {
  fit: SizeFit;
  style?: StyleProp<ViewStyle>;
}) {
  if (fit !== 'not_in_size') return null;
  return (
    <View
      accessible
      accessibilityLabel="Not available in your size"
      style={[styles.pill, style]}>
      <Text style={styles.text} numberOfLines={1}>
        Not in your size
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 11,
    backgroundColor: Closet.linen,
  },
  text: { ...Type.tiny, color: Closet.ink },
});
