import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Closet, Type } from '@/constants/theme';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';

import { withClosetPhotos } from '../outfits';
import type { SavedOutfit } from '../types';
import { useSheetTone } from './SheetKit';

export function SavedOutfitGrid({
  outfits,
  closet,
  disabled,
  onPress,
}: {
  outfits: readonly SavedOutfit[];
  closet: ReadonlyMap<string, ClosetGarment> | null;
  disabled?: boolean;
  onPress: (outfit: SavedOutfit) => void;
}) {
  const navy = useSheetTone() === 'navy';
  return (
    <View style={styles.grid}>
      {outfits.map((outfit) => (
        <Pressable
          key={outfit.id}
          accessibilityRole="button"
          accessibilityLabel={outfit.name}
          disabled={disabled}
          onPress={() => onPress(outfit)}
          style={({ pressed }) => [styles.card, (pressed || disabled) && styles.dimmed]}>
          <OutfitCollage
            pieces={withClosetPhotos(outfit.pieces, closet)}
            size="thumb"
            style={[styles.collage, !navy && styles.collageOnIvory]}
          />
          <Text style={[styles.name, navy && { color: Closet.ivory }]} numberOfLines={1}>
            {outfit.name}
          </Text>
          <Text style={[styles.meta, navy && { color: Closet.muted }]}>
            {outfit.pieces.length} {outfit.pieces.length === 1 ? 'piece' : 'pieces'}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 20 },
  card: { width: '47.6%', gap: 1 },
  collage: { width: '100%', height: 190, marginBottom: 7 },
  collageOnIvory: { backgroundColor: Closet.paper, borderWidth: 1, borderColor: Closet.linen },
  name: { ...Type.label, color: Closet.ink },
  meta: { ...Type.tiny, color: Closet.mutedInk },
  dimmed: { opacity: 0.6 },
});
