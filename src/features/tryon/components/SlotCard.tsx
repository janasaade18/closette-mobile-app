import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={piece ? `${SLOT_TITLES[slot]}: ${piece.name}. Change` : `Add a ${SLOT_TITLES[slot].toLowerCase()}`}
      onPress={onPress}
      style={({ pressed }) => [styles.card, piece && styles.filled, blocked && styles.blocked, pressed && styles.pressed]}>
      <View style={styles.header}>
        <Text style={styles.slotTitle}>{SLOT_TITLES[slot]}</Text>
        {piece ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${piece.name}`}
            hitSlop={10}
            onPress={onRemove}
            style={styles.remove}>
            <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={12} tintColor={Colors.light.primary} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.art}>
        {piece?.imageUrl ? (
          <Image source={{ uri: piece.imageUrl }} style={styles.image} contentFit="contain" transition={150} />
        ) : (
          <View style={styles.empty}>
            <SymbolView
              name={{ ios: 'plus', android: 'add', web: 'add' }}
              size={20}
              tintColor={blocked ? Colors.light.textSecondary : Colors.light.primary}
            />
            <Text style={[styles.emptyText, blocked && styles.blockedText]}>{blockedReason ?? 'Add'}</Text>
          </View>
        )}
      </View>

      {piece ? (
        <View>
          <Text numberOfLines={1} style={styles.name}>
            {piece.name}
          </Text>
          <Text numberOfLines={1} style={styles.source}>
            {piece.source === 'closet' ? 'My closet' : piece.brandName ?? 'Shop'}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minHeight: 190,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.light.borderBlue,
    backgroundColor: Colors.light.backgroundElement,
    gap: 8,
  },
  filled: { borderStyle: 'solid', borderColor: Colors.light.border },
  blocked: { opacity: 0.55 },
  pressed: { opacity: 0.8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  slotTitle: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  remove: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.backgroundSelected,
  },
  art: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: Colors.light.canvas,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', height: '100%' },
  empty: { alignItems: 'center', gap: 4, paddingHorizontal: 6 },
  emptyText: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.primary, textAlign: 'center' },
  blockedText: { color: Colors.light.textSecondary },
  name: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.text },
  source: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
});
