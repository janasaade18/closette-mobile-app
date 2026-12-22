import { useEffect } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { isSafeBuyUrl, openBuyLink, type BuySource } from '@/features/shop/buy';
import { logProductEvent } from '@/features/shop/productEvents';

export function FeaturedProductSheet({
  product,
  returnTo,
  buySource,
  onClose,
}: {
  product: CatalogProduct | null;
  returnTo: '/shop' | '/home';
  buySource: BuySource;
  onClose: () => void;
}) {
  const router = useRouter();
  const canTryOn = product?.category === 'Shoes' || product?.category === 'Bags';
  const canBuy = Boolean(product && isSafeBuyUrl(product.affiliateUrl));

  const productId = product?.id ?? null;

  useEffect(() => {
    if (!productId) return;
    void logProductEvent(productId, 'view', buySource);
  }, [productId, buySource]);

  return (
    <Modal
      visible={Boolean(product)}
      animationType="slide"
      transparent
      onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close featured product" onPress={onClose} style={styles.dismiss} />
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content}>
            {product?.imageUrl ? (
              <Image source={{ uri: product.imageUrl }} style={styles.photo} contentFit="contain" />
            ) : (
              <View style={styles.photo} />
            )}
            <Text style={styles.name}>{product?.name}</Text>
            <Text style={styles.brand}>{product?.brandName}</Text>
            <Text style={styles.price}>{formatPrice(product?.price)}</Text>
            {product?.description ? <Text style={styles.description}>{product.description}</Text> : null}
            {canBuy && product ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => void openBuyLink(product, buySource)}
                style={styles.primary}>
                <Text style={styles.primaryText}>Buy</Text>
              </Pressable>
            ) : null}
            {canTryOn && product ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onClose();
                  router.push({
                    pathname: '/miroir',
                    params: {
                      product: product.name,
                      price: product.price == null ? '' : String(product.price),
                      category: product.category ?? '',
                      source: 'brand',
                      returnTo,
                    },
                  });
                }}
                style={styles.primary}>
                <Text style={styles.primaryText}>Try on</Text>
              </Pressable>
            ) : null}
            {product ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  onClose();
                  router.push({ pathname: '/brands/[brandId]', params: { brandId: product.brandId } });
                }}
                style={styles.secondary}>
                <Text style={styles.secondaryText}>View brand</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.close}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(18, 38, 63, 0.35)' },
  dismiss: { flex: 1 },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: Colors.light.canvas,
    paddingBottom: 24,
  },
  content: { paddingHorizontal: PageGutter, paddingTop: 20, paddingBottom: 12, gap: 8 },
  photo: {
    width: '100%',
    height: 280,
    borderRadius: 24,
    backgroundColor: Colors.light.softBlue,
  },
  name: { fontFamily: Typeface.display, fontSize: 28, color: Colors.light.primary, marginTop: 8 },
  brand: { fontFamily: Typeface.body, fontSize: 15, color: Colors.light.textSecondary },
  price: { fontFamily: Typeface.bodyStrong, fontSize: 18, color: Colors.light.primary },
  description: { fontFamily: Typeface.body, fontSize: 15, lineHeight: 22, color: Colors.light.textSecondary },
  primary: {
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
    marginTop: 8,
  },
  primaryText: { fontFamily: Typeface.display, fontSize: 16, color: Colors.light.onPrimary },
  secondary: {
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
  },
  secondaryText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  close: { height: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
});
