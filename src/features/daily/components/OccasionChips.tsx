import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/closet';
import { Closet, PageGutter, Type } from '@/constants/theme';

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
        style={styles.scroll}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        {OCCASION_CHIPS.map((chip) => (
          <Chip
            key={chip.id}
            label={chip.label}
            on={chip.id === selectedChipId}
            disabled={disabled}
            onPress={() => onSelect(chip)}
          />
        ))}
      </ScrollView>
      {fallbackMessage ? (
        <Text style={styles.fallbackNote}>{fallbackMessage}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  scroll: { marginHorizontal: -PageGutter },
  row: { gap: 8, paddingHorizontal: PageGutter },
  fallbackNote: { ...Type.small, color: Closet.muted },
});
