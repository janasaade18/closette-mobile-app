import { SymbolView } from 'expo-symbols';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import type { ClosetIcon } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import {
  CLOSET_BUCKETS,
  type ClosetBucket,
} from '@/features/closet/utils/closetOrganize';

type Props = {
  selected: ClosetBucket;
  counts: Record<ClosetBucket, number>;
  onSelect: (bucket: ClosetBucket) => void;
};

const ICONS: Record<ClosetBucket, ClosetIcon> = {
  all: { ios: 'hanger', android: 'checkroom', web: 'checkroom' },
  tops: { ios: 'tshirt', android: 'apparel', web: 'apparel' },
  bottoms: { ios: 'rectangle.split.2x1', android: 'styler', web: 'styler' },
  'one-piece': { ios: 'figure.dress.line.vertical.figure', android: 'girl', web: 'girl' },
  outerwear: { ios: 'jacket', android: 'dry_cleaning', web: 'dry_cleaning' },
  footwear: { ios: 'shoe', android: 'steps', web: 'steps' },
  accessories: { ios: 'handbag', android: 'shopping_bag', web: 'shopping_bag' },
};

/** One compartment of the closet for each category. */
export function ClosetCategoryRail({ selected, counts, onSelect }: Props) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.scroll}
      contentContainerStyle={styles.row}>
      {CLOSET_BUCKETS.map((bucket) => {
        const active = selected === bucket.id;
        const color = active ? Closet.ink : Closet.ivory;
        return (
          <Pressable
            key={bucket.id}
            accessibilityRole="tab"
            accessibilityLabel={`${bucket.label}, ${counts[bucket.id]}`}
            accessibilityState={{ selected: active }}
            onPress={() => onSelect(bucket.id)}
            style={[styles.tile, active ? styles.tileOn : styles.tileOff]}>
            <SymbolView name={ICONS[bucket.id]} size={24} tintColor={active ? Closet.ink : Closet.brassLight} />
            <Text style={[Type.tiny, { color }]} numberOfLines={1}>
              {bucket.label}
            </Text>
            <Text style={[Type.tiny, { color: active ? Closet.ink : Closet.muted }]}>{counts[bucket.id]}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { marginHorizontal: -PageGutter },
  row: { gap: 10, paddingHorizontal: PageGutter },
  tile: {
    width: 78,
    height: 86,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1,
  },
  tileOn: { borderColor: Closet.brass, ...Surface.brass },
  tileOff: { borderColor: Closet.edge, ...Surface.drawer },
});
