import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Colors, Typeface } from '@/constants/theme';

import { MAX_EXTRAS } from '../slots';
import type { TryOnExtra } from '../types';

type Props = {
  extras: TryOnExtra[];
  /** Leave these out to only show the pieces. */
  onAdd?: () => void;
  onRemove?: (extra: TryOnExtra) => void;
};

/** Shoes, a bag and accessories. They go next to the picture, not on the person. */
export function ExtrasRow({ extras, onAdd, onRemove }: Props) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {extras.map((extra) => (
        <View key={`${extra.source}:${extra.id}`} style={styles.item}>
          <View style={styles.art}>
            {extra.imageUrl ? (
              <Image source={{ uri: extra.imageUrl }} style={styles.image} contentFit="contain" transition={120} />
            ) : null}
            {onRemove ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove ${extra.name}`}
                hitSlop={10}
                onPress={() => onRemove(extra)}
                style={styles.remove}>
                <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={11} tintColor={Colors.light.primary} />
              </Pressable>
            ) : null}
          </View>
          <Text numberOfLines={1} style={styles.name}>
            {extra.name}
          </Text>
        </View>
      ))}
      {onAdd && extras.length < MAX_EXTRAS ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add shoes, a bag or an accessory"
          onPress={onAdd}
          style={({ pressed }) => [styles.art, styles.add, pressed && styles.pressed]}>
          <SymbolView name={{ ios: 'plus', android: 'add', web: 'add' }} size={18} tintColor={Colors.light.primary} />
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: 10 },
  item: { width: 88, gap: 6 },
  art: {
    width: 88,
    height: 96,
    padding: 8,
    borderRadius: 16,
    backgroundColor: Colors.light.backgroundElement,
  },
  image: { width: '100%', height: '100%' },
  remove: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.canvas,
  },
  add: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.light.borderBlue,
  },
  pressed: { opacity: 0.8 },
  addText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  name: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
});
