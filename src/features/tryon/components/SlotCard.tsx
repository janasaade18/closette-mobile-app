import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icons } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';

import { SLOT_TITLES } from '../slots';
import type { TryOnSelection, TryOnSlot } from '../types';

type Props = {
  slot: TryOnSlot;
  piece: TryOnSelection | undefined;
  blockedReason: string | null;
  onPress: () => void;
  onRemove: () => void;
};

export function SlotCard({ slot, piece, blockedReason, onPress, onRemove }: Props) {
  const blocked = Boolean(blockedReason) && !piece;

  return (
    <View style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={piece ? `${SLOT_TITLES[slot]}: ${piece.name}. Change` : `Add a ${SLOT_TITLES[slot].toLowerCase()}`}
        onPress={onPress}
        style={({ pressed }) => [styles.tile, piece ? styles.filled : styles.open, blocked && styles.blocked, pressed && styles.pressed]}>
        {piece ? (
          <>
            <View style={styles.light} />
            {piece.imageUrl ? (
              <Image source={{ uri: piece.imageUrl }} style={styles.image} contentFit="contain" transition={150} />
            ) : (
              <SymbolView name={Icons.hanger} size={26} tintColor={Closet.linen} />
            )}
          </>
        ) : (
          <SymbolView name={Icons.add} size={20} tintColor={blocked ? Closet.muted : Closet.brassLight} />
        )}
      </Pressable>
      {piece ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Remove ${piece.name}`}
          hitSlop={10}
          onPress={onRemove}
          style={styles.remove}>
          <SymbolView name={Icons.close} size={11} tintColor={Closet.ivory} />
        </Pressable>
      ) : null}
      <Text style={styles.title} numberOfLines={1}>
        {SLOT_TITLES[slot]}
      </Text>
      <Text style={styles.note} numberOfLines={2}>
        {piece
          ? piece.source === 'closet'
            ? 'My closet'
            : piece.brandName ?? 'Shop'
          : blockedReason ?? 'Add'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', gap: 2 },
  tile: {
    width: '100%',
    height: 80,
    borderRadius: 14,
    marginBottom: 5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  filled: { backgroundColor: Closet.lining, padding: 6 },
  open: { backgroundColor: Closet.night, borderWidth: 1, borderColor: Closet.edge },
  blocked: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
  light: { position: 'absolute', top: 0, right: 0, left: 0, height: 18, ...Surface.light },
  image: { width: '100%', height: '100%' },
  remove: {
    position: 'absolute',
    top: -6,
    right: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.ink,
    borderWidth: 1,
    borderColor: Closet.brass,
  },
  title: { ...Type.smallBold, color: Closet.ivory },
  note: { ...Type.tiny, color: Closet.muted, textAlign: 'center' },
});
