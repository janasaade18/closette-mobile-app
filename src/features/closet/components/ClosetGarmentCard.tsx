import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Colors, Typeface } from '@/constants/theme';
import {
  garmentColorHex,
  garmentColorName,
  garmentDisplayName,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import { shadeLabel } from '@/features/closet/utils/colorFamilies';
import {
  bucketLabel,
  resolveClosetBucket,
} from '@/features/closet/utils/closetOrganize';

type Props = {
  garment: ClosetGarment;
  index: number;
  onPress: () => void;
};

export function ClosetGarmentCard({ garment, index, onPress }: Props) {
  const hex = garmentColorHex(garment);
  const colorName = shadeLabel(garmentColorName(garment));
  const bucket = resolveClosetBucket(garment);

  return (
    <Animated.View
      entering={FadeInDown.delay(Math.min(index, 10) * 40).duration(320)}
      style={styles.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${garmentDisplayName(garment)}, ${colorName}`}
        onPress={onPress}
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
        <View style={styles.imageStage}>
          {garment.cutout_url ? (
            <Image
              source={{ uri: garment.cutout_url }}
              style={styles.image}
              resizeMode="contain"
            />
          ) : (
            <View style={[styles.fallback, { backgroundColor: hex }]} />
          )}
          <View style={[styles.swatch, { backgroundColor: hex }]} />
        </View>
        <View style={styles.meta}>
          <Text style={styles.name} numberOfLines={1}>
            {garmentDisplayName(garment)}
          </Text>
          <Text style={styles.detail} numberOfLines={1}>
            {colorName} · {bucketLabel(bucket)}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '48.5%',
  },
  card: {
    backgroundColor: Colors.light.backgroundElement,
    borderRadius: 22,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.985 }],
  },
  imageStage: {
    width: '100%',
    aspectRatio: 0.82,
    backgroundColor: Colors.light.softBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '78%',
    height: '78%',
  },
  fallback: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  swatch: {
    position: 'absolute',
    right: 10,
    bottom: 10,
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: Colors.light.onPrimary,
  },
  meta: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 2,
  },
  name: {
    fontFamily: Typeface.displayMedium,
    fontSize: 16,
    color: Colors.light.primary,
  },
  detail: {
    fontFamily: Typeface.body,
    fontSize: 12,
    color: Colors.light.textSecondary,
  },
});
