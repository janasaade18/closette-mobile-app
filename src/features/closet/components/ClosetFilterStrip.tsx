import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import {
  CLOSET_SORT_OPTIONS,
  type ClosetSortKey,
} from '@/features/closet/utils/closetOrganize';

type PaletteItem = { name: string; color: string };

type Props = {
  palette: PaletteItem[];
  patterns: string[];
  selectedColor: string | null;
  selectedPattern: string | null;
  sort: ClosetSortKey;
  onSelectColor: (name: string | null) => void;
  onSelectPattern: (name: string | null) => void;
  onSelectSort: (sort: ClosetSortKey) => void;
};

export function ClosetFilterStrip({
  palette,
  patterns,
  selectedColor,
  selectedPattern,
  sort,
  onSelectColor,
  onSelectPattern,
  onSelectSort,
}: Props) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.sectionLabel}>Colour</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: !selectedColor }}
          onPress={() => onSelectColor(null)}
          style={[styles.pill, !selectedColor && styles.pillOn]}>
          <Text style={[styles.pillText, !selectedColor && styles.pillTextOn]}>
            All
          </Text>
        </Pressable>
        {palette.map((swatch) => {
          const active = selectedColor === swatch.name;
          return (
            <Pressable
              key={swatch.name}
              accessibilityRole="button"
              accessibilityLabel={`${swatch.name} colour`}
              accessibilityState={{ selected: active }}
              onPress={() => onSelectColor(active ? null : swatch.name)}
              style={[styles.swatchWrap, active && styles.swatchWrapOn]}>
              <View
                style={[
                  styles.swatch,
                  { backgroundColor: swatch.color },
                  swatch.name.toLowerCase() === 'white' && styles.whiteBorder,
                ]}
              />
            </Pressable>
          );
        })}
      </ScrollView>

      {patterns.length > 0 ? (
        <>
          <Text style={[styles.sectionLabel, styles.sectionGap]}>Pattern</Text>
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

      <Text style={[styles.sectionLabel, styles.sectionGap]}>Sort</Text>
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
  swatchWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  swatchWrapOn: {
    borderColor: Colors.light.primary,
  },
  swatch: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },
  whiteBorder: {
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
});
