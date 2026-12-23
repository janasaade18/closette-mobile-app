import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { effectivePrice, isOnSale } from '@/features/catalog/sale';
import { formatPrice, type CatalogProduct } from '@/features/catalog/types';
import { useCart } from '@/features/orders/CartContext';
import { formatCurrency } from '@/features/orders/ordersApi';
import { SizeFitLabel } from '@/features/shop/components/SizeFitLabel';
import { logProductEvent } from '@/features/shop/productEvents';
import { sizeFit, sizeKind } from '@/features/shop/sizeFit';
import { sizeLabel } from '@/features/shop/sizeLabel';
import { isTryOnCategory } from '@/features/tryon/slots';
import type { OrderSource } from '@/lib/database.types';

/** Where the sheet was opened from. Saved with views, cart taps and orders. */
export type SheetSource = OrderSource | 'home';

export function FeaturedProductSheet({
  product,
  source,
  onClose,
}: {
  product: CatalogProduct | null;
  source: SheetSource;
  onClose: () => void;
}) {
  const router = useRouter();
  const { profile } = useAuth();
  const { addToCart, itemCount } = useCart();
  const isOutOfStock = Boolean(product?.outOfStock);
  const canTryOn = isTryOnCategory(product?.category);
  const productSizeFit = product ? sizeFit(product, profile) : null;

  const sizes = product?.sizes ?? [];
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [pickedSize, setPickedSize] = useState<{ productId: string; size: string } | null>(null);
  const [askSize, setAskSize] = useState(false);

  const productId = product?.id ?? null;
  const kind = product ? sizeKind(product) : null;
  const ownSize = (kind === 'top' ? profile?.top_size : kind === 'bottom' ? profile?.bottom_size : null)?.trim();
  // Their own size is chosen for them when the product has it.
  const size =
    pickedSize && pickedSize.productId === productId
      ? pickedSize.size
      : (sizes.find((item) => item === ownSize) ?? null);

  useEffect(() => {
    if (!productId) return;
    void logProductEvent(productId, 'view', source);
  }, [productId, source]);

  const handleClose = () => {
    setAddedFeedback(false);
    setAskSize(false);
    setPickedSize(null);
    onClose();
  };

  const handleAddToCart = () => {
    if (!product || isOutOfStock) return;
    if (sizes.length > 0 && !size) {
      setAskSize(true);
      return;
    }
    addToCart(product, { size, source: source === 'home' ? 'featured' : source });
    void logProductEvent(product.id, 'add_to_cart', source);
    setAddedFeedback(true);
  };

  const unitPrice = product ? effectivePrice(product) ?? 0 : 0;

  return (
    <Modal
      visible={Boolean(product)}
      animationType="slide"
      transparent
      onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close featured product"
          onPress={handleClose}
          style={styles.dismiss}
        />
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.photoWrap}>
              {product?.imageUrl ? (
                <Image source={{ uri: product.imageUrl }} style={styles.photo} contentFit="contain" />
              ) : (
                <View style={styles.photo} />
              )}
              {isOutOfStock ? (
                <View style={styles.outOfStockBanner}>
                  <Text style={styles.outOfStockBannerText}>Out of stock</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.name}>{product?.name}</Text>
            <Text style={styles.brand}>{product?.brandName}</Text>
            {product && isOnSale(product) ? (
              <View style={styles.saleRow}>
                <View style={styles.saleBadge}>
                  <Text style={styles.saleBadgeText}>Sale</Text>
                </View>
                <Text style={styles.salePrice}>{formatPrice(product.salePrice)}</Text>
                <Text style={styles.strikePrice}>{formatPrice(product.price)}</Text>
              </View>
            ) : (
              <Text style={styles.price}>{formatPrice(product?.price)}</Text>
            )}
            <SizeFitLabel fit={productSizeFit} />
            {product?.description ? <Text style={styles.description}>{product.description}</Text> : null}

            {isOutOfStock ? (
              <View style={styles.outOfStockNotice}>
                <Text style={styles.outOfStockNoticeTitle}>Currently out of stock</Text>
                <Text style={styles.outOfStockNoticeBody}>
                  This item is unavailable for purchase right now. Check back soon or explore the brand.
                </Text>
              </View>
            ) : null}

            {!isOutOfStock && sizes.length > 0 ? (
              <View style={styles.sizes}>
                <Text style={[styles.sizesTitle, askSize && !size && styles.sizesAsk]}>
                  {askSize && !size ? 'Choose a size first' : 'Size'}
                </Text>
                <View style={styles.sizeRow}>
                  {sizes.map((item) => {
                    const active = item === size;
                    return (
                      <Pressable
                        key={item}
                        accessibilityRole="button"
                        accessibilityLabel={`Size ${sizeLabel(item)}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          if (productId) setPickedSize({ productId, size: item });
                          setAddedFeedback(false);
                        }}
                        style={[styles.sizeChip, active && styles.sizeChipOn]}>
                        <Text style={[styles.sizeText, active && styles.sizeTextOn]}>{sizeLabel(item)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {addedFeedback ? (
              <View style={styles.addedBox}>
                <Text style={styles.addedText}>Added to your cart</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    handleClose();
                    router.push('/cart');
                  }}
                  style={styles.viewCartPill}>
                  <Text style={styles.viewCartPillText}>View cart ({itemCount})</Text>
                </Pressable>
              </View>
            ) : null}

            {!isOutOfStock && product ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleAddToCart}
                style={styles.primary}>
                <Text style={styles.primaryText}>
                  Add to cart{unitPrice > 0 ? ` · ${formatCurrency(unitPrice)}` : ''}
                </Text>
              </Pressable>
            ) : null}

            {canTryOn && product ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  handleClose();
                  router.push({ pathname: '/see-it-on-me', params: { product: product.id } });
                }}
                style={styles.secondary}>
                <Text style={styles.secondaryText}>See it on me</Text>
              </Pressable>
            ) : null}
            {product ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  handleClose();
                  router.push({ pathname: '/brands/[brandId]', params: { brandId: product.brandId } });
                }}
                style={styles.secondary}>
                <Text style={styles.secondaryText}>View brand</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" onPress={handleClose} style={styles.close}>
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
    maxHeight: '90%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: Colors.light.canvas,
    paddingBottom: 24,
  },
  content: { paddingHorizontal: PageGutter, paddingTop: 20, paddingBottom: 12, gap: 8 },
  photoWrap: { position: 'relative' },
  photo: {
    width: '100%',
    height: 260,
    borderRadius: 24,
    backgroundColor: Colors.light.softBlue,
  },
  outOfStockBanner: {
    position: 'absolute',
    top: 12,
    left: 12,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: '#B42318',
  },
  outOfStockBannerText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#FFFFFF' },
  name: { fontFamily: Typeface.display, fontSize: 28, color: Colors.light.primary, marginTop: 8 },
  brand: { fontFamily: Typeface.body, fontSize: 15, color: Colors.light.textSecondary },
  price: { fontFamily: Typeface.bodyStrong, fontSize: 18, color: Colors.light.primary },
  saleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  saleBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: '#C87941',
  },
  saleBadgeText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#FFFFFF' },
  salePrice: { fontFamily: Typeface.bodyStrong, fontSize: 19, color: '#B42318' },
  strikePrice: {
    fontFamily: Typeface.body,
    fontSize: 15,
    color: Colors.light.textSecondary,
    textDecorationLine: 'line-through',
  },
  description: { fontFamily: Typeface.body, fontSize: 15, lineHeight: 22, color: Colors.light.textSecondary },
  outOfStockNotice: {
    borderRadius: 18,
    padding: 14,
    backgroundColor: '#FEE4E2',
    gap: 4,
    marginTop: 6,
  },
  outOfStockNoticeTitle: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#B42318' },
  outOfStockNoticeBody: { fontFamily: Typeface.body, fontSize: 13, color: '#7A271A', lineHeight: 18 },
  sizes: { gap: 8, marginTop: 4 },
  sizesTitle: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  sizesAsk: { color: '#B42318' },
  sizeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sizeChip: {
    minWidth: 48,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.backgroundElement,
  },
  sizeChipOn: { backgroundColor: Colors.light.primary, borderColor: Colors.light.primary },
  sizeText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  sizeTextOn: { color: Colors.light.onPrimary },
  addedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#ECFDF3',
    borderWidth: 1,
    borderColor: '#ABEFC6',
    marginTop: 4,
  },
  addedText: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: '#067647' },
  viewCartPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: '#067647',
  },
  viewCartPillText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#FFFFFF' },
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
