import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import {
  CLOSET_SORT_OPTIONS,
  type ClosetSortKey,
} from '@/features/closet/utils/closetOrganize';

type Props = {
  patterns: string[];
  selectedPattern: string | null;
  sort: ClosetSortKey;
  onSelectPattern: (name: string | null) => void;
  onSelectSort: (sort: ClosetSortKey) => void;
};

export function ClosetFilterStrip({
  patterns,
  selectedPattern,
  sort,
  onSelectPattern,
  onSelectSort,
}: Props) {
  return (
    <View style={styles.wrap}>
      {patterns.length > 0 ? (
        <>
          <Text style={styles.sectionLabel}>Pattern</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.row}>
            <Pressable
              onPress={() => onSelectPattern(null)}
              style={[styles.pill, !selectedPattern && styles.pillOn]}>
              <Text
                style={[styles.pillText, !selectedPattern && styles.pillTextOn]}>
                Any
              </Text>
            </Pressable>
            {patterns.map((pattern) => {
              const active = selectedPattern === pattern;
              return (
                <Pressable
                  key={pattern}
                  onPress={() => onSelectPattern(active ? null : pattern)}
                  style={[styles.pill, active && styles.pillOn]}>
                  <Text style={[styles.pillText, active && styles.pillTextOn]}>
                    {pattern}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      ) : null}

      <Text style={[styles.sectionLabel, patterns.length > 0 && styles.sectionGap]}>Sort</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        {CLOSET_SORT_OPTIONS.map((option) => {
          const active = sort === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => onSelectSort(option.id)}
              style={[styles.pill, active && styles.pillOn]}>
              <Text style={[styles.pillText, active && styles.pillTextOn]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  sectionLabel: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    color: Colors.light.textSecondary,
  },
  sectionGap: {
    marginTop: 8,
  },
  row: {
    gap: 8,
    paddingRight: 8,
    alignItems: 'center',
  },
  pill: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillOn: {
    backgroundColor: Colors.light.primary,
    borderColor: Colors.light.primary,
  },
  pillText: {
    fontFamily: Typeface.body,
    fontSize: 13,
    color: Colors.light.primary,
  },
  pillTextOn: {
    color: Colors.light.onPrimary,
  },
});
