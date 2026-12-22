import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';
import type { ClosetGarment } from '@/features/closet/types';
import { OutfitCollage } from '@/features/daily/components/OutfitCollage';

import { withClosetPhotos } from '../outfits';
import type { SavedOutfit } from '../types';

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
            style={styles.collage}
          />
          <Text style={styles.name} numberOfLines={2}>
            {outfit.name}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 18 },
  card: { width: '48%', gap: 8 },
  collage: { width: '100%', height: 176, borderRadius: 22 },
  name: { fontFamily: Typeface.bodyStrong, fontSize: 14, lineHeight: 19, color: Colors.light.primary },
  dimmed: { opacity: 0.6 },
});
