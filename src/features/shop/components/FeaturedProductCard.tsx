import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { Colors, Typeface } from '@/constants/theme';
import { isOnSale } from '@/features/catalog/sale';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';

export function FeaturedProductCard({
  product,
  onPress,
}: {
  product: CatalogProduct;
  onPress: () => void;
}) {
  const onSale = isOnSale(product);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={product.name}
      onPress={onPress}
      style={styles.card}>
      <View style={styles.photoWrap}>
        {product.imageUrl ? (
          <Image source={{ uri: product.imageUrl }} style={styles.photo} contentFit="cover" />
        ) : (
          <View style={styles.photo} />
        )}
        {product.outOfStock ? (
          <View style={styles.outOfStockBadge}>
            <Text style={styles.outOfStockBadgeText}>Out of stock</Text>
          </View>
        ) : onSale ? (
          <View style={styles.saleBadge}>
            <Text style={styles.saleBadgeText}>Sale</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.name} numberOfLines={1}>
        {product.name}
      </Text>
      <Text style={styles.brand} numberOfLines={1}>
        {product.brandName}
      </Text>
      {onSale ? (
        <View style={styles.priceRow}>
          <Text style={styles.salePrice}>{formatPrice(product.salePrice)}</Text>
          <Text style={styles.regularPriceStrike}>{formatPrice(product.price)}</Text>
        </View>
      ) : (
        <Text style={styles.price}>{formatPrice(product.price)}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 148,
    borderRadius: 22,
    padding: 10,
    backgroundColor: Colors.light.backgroundElement,
    gap: 4,
  },
  photoWrap: {
    height: 120,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: Colors.light.softBlue,
  },
  photo: { width: '100%', height: '100%' },
  saleBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#C87941',
  },
  saleBadgeText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: '#FFFFFF' },
  outOfStockBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#B42318',
  },
  outOfStockBadgeText: { fontFamily: Typeface.bodyStrong, fontSize: 11, color: '#FFFFFF' },
  name: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  brand: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  price: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.primary },
  salePrice: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
  regularPriceStrike: {
    fontFamily: Typeface.body,
    fontSize: 12,
    color: Colors.light.textSecondary,
    textDecorationLine: 'line-through',
  },
});
