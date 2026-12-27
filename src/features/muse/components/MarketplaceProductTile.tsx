import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';

import { Closet, Surface, Type } from '@/constants/theme';
import { formatPrice } from '@/features/catalog/types';

type TileProduct = {
  name: string;
  brand: string;
  price: number | null;
  image_url?: string | null;
  in_stock?: boolean;
};

type Props = {
  product: TileProduct;
  badge?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
};

export function MarketplaceProductTile({
  product,
  badge,
  onPress,
  style,
  compact = false,
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.tile, compact && styles.tileCompact, style]}>
      <View style={[styles.imageWrap, compact && styles.imageWrapCompact]}>
        <View style={styles.light} />
        {product.image_url ? (
          <Image source={{ uri: product.image_url }} style={styles.image} contentFit="contain" transition={150} />
        ) : null}
        {badge ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
        {!product.in_stock ? (
          <View style={styles.soldOut}>
            <Text style={styles.soldOutText}>Sold out</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.brand} numberOfLines={1}>
        {product.brand}
      </Text>
      <Text style={styles.name} numberOfLines={1}>
        {product.name}
      </Text>
      {product.price != null ? <Text style={styles.price}>{formatPrice(product.price)}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { width: 156, gap: 1 },
  tileCompact: { width: 124 },
  imageWrap: {
    height: 164,
    borderRadius: 14,
    padding: 12,
    marginBottom: 7,
    overflow: 'hidden',
    backgroundColor: Closet.lining,
  },
  imageWrapCompact: { height: 132 },
  light: { position: 'absolute', top: 0, right: 0, left: 0, height: 26, ...Surface.light },
  image: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute',
    left: 8,
    top: 8,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 11,
    backgroundColor: Closet.ink,
  },
  badgeText: { ...Type.tiny, color: Closet.ivory },
  soldOut: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(17, 38, 74, 0.6)',
  },
  soldOutText: { ...Type.smallBold, color: Closet.ivory },
  brand: { ...Type.tiny, color: Closet.muted },
  name: { ...Type.label, color: Closet.ivory },
  price: { ...Type.smallBold, color: Closet.brass },
});
