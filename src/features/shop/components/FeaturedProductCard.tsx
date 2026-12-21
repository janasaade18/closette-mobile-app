import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { Colors, Typeface } from '@/constants/theme';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';

export function FeaturedProductCard({
  product,
  onPress,
}: {
  product: CatalogProduct;
  onPress: () => void;
}) {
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
      </View>
      <Text style={styles.name} numberOfLines={1}>
        {product.name}
      </Text>
      <Text style={styles.brand} numberOfLines={1}>
        {product.brandName}
      </Text>
      <Text style={styles.price}>{formatPrice(product.price)}</Text>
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
  name: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  brand: { fontFamily: Typeface.body, fontSize: 12, color: Colors.light.textSecondary },
  price: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.primary },
});
