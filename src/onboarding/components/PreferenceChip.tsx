import { Pressable, StyleSheet, Text } from 'react-native';

import { Chip } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';

interface PreferenceChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** `size` is the square one for clothing sizes; five of them fill a row. */
  shape?: 'pill' | 'size';
}

export default function PreferenceChip({
  label,
  selected,
  onPress,
  shape = 'pill',
}: PreferenceChipProps) {
  if (shape === 'pill') return <Chip label={label} on={selected} onPress={onPress} />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.size, selected && styles.sizeOn]}>
      <Text style={[Type.label, { color: selected ? Closet.ink : Closet.ivory }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  size: {
    flex: 1,
    maxWidth: 64,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.night,
    borderWidth: 1,
    borderColor: Closet.edge,
  },
  sizeOn: { ...Surface.brass, borderColor: Closet.brass },
});
