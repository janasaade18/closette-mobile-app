import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';

import { IconButton, Icons } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { isOnSale } from '@/features/catalog/sale';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { SizeFitLabel } from '@/features/shop/components/SizeFitLabel';
import { sizeFit, type SizeFit } from '@/features/shop/sizeFit';

export function FeaturedProductCard({
  product,
  fit,
  onPress,
  onTryOn,
  style,
}: {
  product: CatalogProduct;
  fit?: SizeFit;
  onPress: () => void;
  /** Puts a small "try on" button on the picture. */
  onTryOn?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { profile } = useAuth();
  const onSale = isOnSale(product);
  const resolvedFit = fit !== undefined ? fit : sizeFit(product, profile);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={product.name}
      onPress={onPress}
      style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}>
      <View style={styles.box}>
        <View style={styles.light} />
        {product.imageUrl ? (
          <Image source={{ uri: product.imageUrl }} style={styles.photo} contentFit="contain" transition={150} recyclingKey={product.id} />
        ) : (
          <View style={styles.noPhoto}>
            <SymbolView name={Icons.hanger} size={54} tintColor={Closet.linen} />
          </View>
        )}
        {product.outOfStock ? (
          <View style={[styles.badge, styles.badgeOut]}>
            <Text style={styles.badgeOutText}>Out of stock</Text>
          </View>
        ) : onSale ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Sale</Text>
          </View>
        ) : null}
        {onTryOn ? (
          <IconButton
            icon={Icons.person}
            label={`Try on ${product.name}`}
            size={36}
            onPress={onTryOn}
            style={styles.tryOn}
          />
        ) : null}
      </View>
      <Text style={styles.brand} numberOfLines={1}>
        {product.brandName}
      </Text>
      <Text style={styles.name} numberOfLines={1}>
        {product.name}
      </Text>
      <View style={styles.priceRow}>
        <Text style={styles.price}>{formatPrice(onSale ? product.salePrice : product.price)}</Text>
        {onSale ? <Text style={styles.oldPrice}>{formatPrice(product.price)}</Text> : null}
      </View>
      <SizeFitLabel fit={resolvedFit} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { width: 156, gap: 1 },
  pressed: { opacity: 0.75 },
  box: {
    height: 164,
    borderRadius: 14,
    padding: 12,
    marginBottom: 7,
    overflow: 'hidden',
    backgroundColor: Closet.lining,
  },
  light: { position: 'absolute', top: 0, right: 0, left: 0, height: 28, ...Surface.light },
  photo: { width: '100%', height: '100%' },
  noPhoto: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tryOn: { position: 'absolute', right: 8, bottom: 8 },
  badge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 11,
    ...Surface.brass,
  },
  badgeText: { ...Type.tiny, color: Closet.ink },
  badgeOut: { backgroundColor: Closet.ink, backgroundImage: undefined },
  badgeOutText: { ...Type.tiny, color: Closet.ivory },
  brand: { ...Type.tiny, color: Closet.muted },
  name: { ...Type.label, color: Closet.ivory },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  price: { ...Type.smallBold, color: Closet.brass },
  oldPrice: { ...Type.small, color: Closet.muted, textDecorationLine: 'line-through' },
});
