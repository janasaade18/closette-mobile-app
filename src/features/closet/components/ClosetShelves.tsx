import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icons, ShelfRow } from '@/components/closet';
import { Closet, Surface } from '@/constants/theme';
import {
  garmentColorHex,
  garmentColorName,
  garmentDisplayName,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import { shadeLabel } from '@/features/closet/utils/colorFamilies';

/** Three pieces fit on one shelf. */
const PER_SHELF = 3;

/** Clothes standing on oak shelves, three to a shelf. */
export function ClosetShelves({
  garments,
  picked,
  onPress,
}: {
  garments: readonly ClosetGarment[];
  /** Ids to mark with a check, when choosing clothes. */
  picked?: ReadonlySet<string>;
  onPress: (garment: ClosetGarment) => void;
}) {
  const shelves = Array.from({ length: Math.ceil(garments.length / PER_SHELF) }, (_, index) =>
    garments.slice(index * PER_SHELF, (index + 1) * PER_SHELF),
  );
  return (
    <View style={styles.shelves}>
      {shelves.map((shelf) => (
        <ShelfRow key={shelf[0].id}>
          <View style={styles.row}>
            {shelf.map((garment) => (
              <Pressable
                key={garment.id}
                accessibilityRole="button"
                accessibilityLabel={`${garmentDisplayName(garment)}, ${shadeLabel(garmentColorName(garment))}`}
                accessibilityState={picked ? { selected: picked.has(garment.id) } : undefined}
                onPress={() => onPress(garment)}
                style={({ pressed }) => [styles.piece, pressed && styles.pressed]}>
                {garment.cutout_url ? (
                  <Image
                    source={{ uri: garment.cutout_url }}
                    recyclingKey={garment.id}
                    style={styles.image}
                    contentFit="contain"
                    contentPosition="bottom"
                    transition={150}
                  />
                ) : (
                  <SymbolView name={Icons.hanger} size={44} tintColor={garmentColorHex(garment)} />
                )}
                {picked?.has(garment.id) ? (
                  <View style={styles.check}>
                    <SymbolView name={Icons.check} size={14} tintColor={Closet.ink} />
                  </View>
                ) : null}
              </Pressable>
            ))}
            {Array.from({ length: PER_SHELF - shelf.length }, (_, index) => (
              <View key={index} style={styles.piece} />
            ))}
          </View>
        </ShelfRow>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  shelves: { gap: 16 },
  row: { flexDirection: 'row', gap: 14, paddingHorizontal: 14, paddingTop: 14 },
  piece: { flex: 1, height: 104, alignItems: 'center', justifyContent: 'flex-end' },
  pressed: { opacity: 0.7 },
  image: { width: '100%', height: '100%' },
  check: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    ...Surface.brass,
  },
});
