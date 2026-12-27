import { Pressable, StyleSheet, View } from 'react-native';

import { Closet } from '@/constants/theme';

/** What each colour name in the options looks like. */
const SWATCH: Record<string, string> = {
  black: '#1B1B1D',
  white: '#FFFFFF',
  navy: '#1C2C4F',
  beige: '#D9C3A0',
  grey: '#8D9096',
  brown: '#6B4630',
  olive: '#6D7446',
  blue: '#8FAED6',
  cream: '#EFE5D0',
};

export default function ColorDots({
  colors,
  selected,
  onToggle,
}: {
  colors: readonly string[];
  selected: readonly string[];
  onToggle: (color: string) => void;
}) {
  return (
    <View style={styles.row}>
      {colors.map((color) => {
        const on = selected.includes(color);
        return (
          <Pressable
            key={color}
            accessibilityRole="button"
            accessibilityLabel={color}
            accessibilityState={{ selected: on }}
            hitSlop={4}
            onPress={() => onToggle(color)}
            style={[styles.ring, on && styles.ringOn]}>
            <View style={[styles.dot, { backgroundColor: SWATCH[color] ?? Closet.edge }]} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  ring: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2.5,
    borderColor: 'transparent',
  },
  ringOn: { borderColor: Closet.brass },
  dot: { width: 33, height: 33, borderRadius: 17, borderWidth: 1, borderColor: Closet.edge },
});
