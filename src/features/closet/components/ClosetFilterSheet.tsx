import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip, ClosetButton, SheetHandle } from '@/components/closet';
import { Closet, PageGutter, Type } from '@/constants/theme';
import {
  CLOSET_SORT_OPTIONS,
  type ClosetSortKey,
} from '@/features/closet/utils/closetOrganize';

type Props = {
  visible: boolean;
  /** The colour part, which has its own swatches. */
  children?: ReactNode;
  patterns: string[];
  selectedPattern: string | null;
  sort: ClosetSortKey;
  resultCount: number;
  onSelectPattern: (name: string | null) => void;
  onSelectSort: (sort: ClosetSortKey) => void;
  onReset: () => void;
  onClose: () => void;
};

/** Colour, pattern and order, on an ivory sheet over the closet. */
export function ClosetFilterSheet({
  visible,
  children,
  patterns,
  selectedPattern,
  sort,
  resultCount,
  onSelectPattern,
  onSelectSort,
  onReset,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityLabel="Close filters" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
          <SheetHandle />
          <ScrollView
            showsVerticalScrollIndicator={false}
            style={styles.scroll}
            contentContainerStyle={styles.content}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={styles.title}>
                Filters
              </Text>
              <Pressable accessibilityRole="button" hitSlop={10} onPress={onReset}>
                <Text style={styles.reset}>Reset</Text>
              </Pressable>
            </View>

            {children}

            {patterns.length > 0 ? (
              <View style={styles.group}>
                <Text style={styles.label}>Pattern</Text>
                <View style={styles.chips}>
                  <Chip label="Any" onIvory on={!selectedPattern} onPress={() => onSelectPattern(null)} />
                  {patterns.map((pattern) => (
                    <Chip
                      key={pattern}
                      label={pattern}
                      onIvory
                      on={selectedPattern === pattern}
                      onPress={() => onSelectPattern(selectedPattern === pattern ? null : pattern)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.group}>
              <Text style={styles.label}>Sort</Text>
              <View style={styles.chips}>
                {CLOSET_SORT_OPTIONS.map((option) => (
                  <Chip
                    key={option.id}
                    label={option.label}
                    onIvory
                    on={sort === option.id}
                    onPress={() => onSelectSort(option.id)}
                  />
                ))}
              </View>
            </View>
          </ScrollView>
          <ClosetButton
            label={`Show ${resultCount} ${resultCount === 1 ? 'piece' : 'pieces'}`}
            kind="navy"
            onPress={onClose}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: Closet.scrim },
  sheet: {
    maxHeight: '84%',
    paddingHorizontal: PageGutter,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: Closet.lining,
  },
  scroll: { flexGrow: 0, marginHorizontal: -PageGutter },
  content: { gap: 20, paddingHorizontal: PageGutter, paddingTop: 16, paddingBottom: 20 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { ...Type.title, color: Closet.ink },
  reset: { ...Type.label, color: Closet.rustInk },
  group: { gap: 10 },
  label: { ...Type.headingSmall, color: Closet.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
