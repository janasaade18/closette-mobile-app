import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

import {
  OCCASION_CHIPS,
  type OccasionChip,
  type OccasionChipId,
} from '../occasion';

type Props = {
  selectedChipId: OccasionChipId;
  disabled?: boolean;
  fallbackMessage?: string | null;
  onSelect: (chip: OccasionChip) => void;
};

export function OccasionChips({
  selectedChipId,
  disabled = false,
  fallbackMessage,
  onSelect,
}: Props) {
  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        {OCCASION_CHIPS.map((chip) => {
          const active = chip.id === selectedChipId;
          return (
            <Pressable
              key={chip.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled }}
              disabled={disabled}
              onPress={() => onSelect(chip)}
              style={[
                styles.chip,
                active && styles.chipActive,
                disabled && styles.chipDisabled,
              ]}>
              <Text style={[styles.label, active && styles.labelActive]}>
                {chip.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {fallbackMessage ? (
        <Text style={styles.fallbackNote}>{fallbackMessage}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  row: {
    gap: 8,
    paddingVertical: 1,
  },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  chipActive: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  chipDisabled: {
    opacity: 0.6,
  },
  label: {
    fontSize: 12,
    fontFamily: Typeface.bodyStrong,
    color: Colors.light.primary,
  },
  labelActive: {
    color: Colors.light.onPrimary,
  },
  fallbackNote: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: Typeface.body,
    color: Colors.light.textSecondary,
  },
});
