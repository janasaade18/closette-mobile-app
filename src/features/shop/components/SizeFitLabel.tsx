import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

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
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
  },
  text: {
    fontFamily: Typeface.body,
    fontSize: 12,
    color: Colors.light.textSecondary,
  },
});
