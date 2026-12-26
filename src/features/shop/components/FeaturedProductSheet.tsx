import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ClosetButton, IconButton, Icons, LitBox } from '@/components/closet';
import { Closet, PageGutter, Type } from '@/constants/theme';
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
  const insets = useSafeAreaInsets();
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
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
            <LitBox rail style={styles.photoBox}>
              {product?.imageUrl ? (
                <Image source={{ uri: product.imageUrl }} style={styles.photo} contentFit="contain" transition={150} />
              ) : (
                <View style={[styles.photo, styles.noPhoto]}>
                  <SymbolView name={Icons.hanger} size={90} tintColor={Closet.linen} />
                </View>
              )}
              {isOutOfStock || (product && isOnSale(product)) ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{isOutOfStock ? 'Out of stock' : 'Sale'}</Text>
                </View>
              ) : null}
            </LitBox>

            <View style={styles.content}>
              <View>
                <Text style={styles.brand}>{product?.brandName}</Text>
                <View style={styles.nameRow}>
                  <Text accessibilityRole="header" style={styles.name}>
                    {product?.name}
                  </Text>
                  {product && isOnSale(product) ? (
                    <View style={styles.prices}>
                      <Text style={[styles.price, styles.salePrice]}>{formatPrice(product.salePrice)}</Text>
                      <Text style={styles.oldPrice}>{formatPrice(product.price)}</Text>
                    </View>
                  ) : (
                    <Text style={styles.price}>{formatPrice(product?.price)}</Text>
                  )}
                </View>
                <SizeFitLabel fit={productSizeFit} />
              </View>
              {product?.description ? <Text style={styles.description}>{product.description}</Text> : null}

              {isOutOfStock ? (
                <View style={styles.notice}>
                  <Text style={styles.noticeTitle}>Out of stock right now</Text>
                  <Text style={styles.noticeBody}>Check back soon, or see what else the brand has.</Text>
                </View>
              ) : null}

              {!isOutOfStock && sizes.length > 0 ? (
                <View style={styles.sizes}>
                  <View style={styles.sizesHead}>
                    <Text style={[styles.sizesTitle, askSize && !size && styles.sizesAsk]}>
                      {askSize && !size ? 'Choose a size first' : 'Size'}
                    </Text>
                    {ownSize && sizes.includes(ownSize) ? (
                      <Text style={styles.yourSize}>{sizeLabel(ownSize)} is your size</Text>
                    ) : null}
                  </View>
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
                          style={[styles.size, active && styles.sizeOn]}>
                          <Text style={[styles.sizeText, active && styles.sizeTextOn]}>{sizeLabel(item)}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ) : null}

              {addedFeedback ? (
                <View style={styles.added}>
                  <SymbolView name={Icons.check} size={20} tintColor={Closet.oliveInk} />
                  <Text style={styles.addedText}>Added to your cart</Text>
                  <Pressable
                    accessibilityRole="button"
                    hitSlop={8}
                    onPress={() => {
                      handleClose();
                      router.push('/cart');
                    }}>
                    <Text style={styles.viewCart}>View cart ({itemCount})</Text>
                  </Pressable>
                </View>
              ) : null}

              {!isOutOfStock && product ? (
                <ClosetButton
                  kind="navy"
                  label={unitPrice > 0 ? `Add to cart, ${formatCurrency(unitPrice)}` : 'Add to cart'}
                  onPress={handleAddToCart}
                />
              ) : null}

              {product ? (
                <View style={styles.buttons}>
                  {canTryOn ? (
                    <ClosetButton
                      kind="quiet"
                      label="See it on me"
                      style={styles.half}
                      onPress={() => {
                        handleClose();
                        router.push({ pathname: '/see-it-on-me', params: { product: product.id } });
                      }}
                    />
                  ) : null}
                  <ClosetButton
                    kind="quiet"
                    label="View brand"
                    style={styles.half}
                    onPress={() => {
                      handleClose();
                      router.push({ pathname: '/brands/[brandId]', params: { brandId: product.brandId } });
                    }}
                  />
                </View>
              ) : null}
            </View>
          </ScrollView>
          <IconButton icon={Icons.close} tone="linen" label="Close" onPress={handleClose} style={styles.close} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: Closet.scrim },
  dismiss: { flex: 1, minHeight: 48 },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
    backgroundColor: Closet.ivory,
  },
  photoBox: { borderRadius: 0, boxShadow: undefined, elevation: 0 },
  photo: { width: '100%', height: 300, marginTop: 36, marginBottom: 12 },
  noPhoto: { alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 14, right: 16 },
  badge: {
    position: 'absolute',
    top: 20,
    left: 18,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: Closet.ink,
  },
  badgeText: { ...Type.tiny, color: Closet.ivory },
  content: { paddingHorizontal: PageGutter, paddingTop: 20, gap: 16 },
  brand: { ...Type.smallBold, color: Closet.brassInk },
  nameRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  name: { flex: 1, ...Type.title, color: Closet.ink },
  prices: { alignItems: 'flex-end' },
  price: { ...Type.title, color: Closet.ink },
  salePrice: { color: Closet.rustInk },
  oldPrice: { ...Type.small, color: Closet.mutedInk, textDecorationLine: 'line-through' },
  description: { ...Type.body, color: Closet.mutedInk },
  notice: { gap: 2, padding: 14, borderRadius: 14, backgroundColor: Closet.rustTint },
  noticeTitle: { ...Type.label, color: Closet.rustInk },
  noticeBody: { ...Type.small, color: Closet.ink },
  sizes: { gap: 10 },
  sizesHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sizesTitle: { ...Type.label, color: Closet.ink },
  sizesAsk: { color: Closet.rustInk },
  yourSize: { ...Type.smallBold, color: Closet.oliveInk },
  sizeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  size: {
    minWidth: 58,
    height: 46,
    paddingHorizontal: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Closet.linen,
    backgroundColor: Closet.paper,
  },
  sizeOn: { borderColor: Closet.ink, backgroundColor: Closet.ink },
  sizeText: { ...Type.label, color: Closet.ink },
  sizeTextOn: { color: Closet.ivory },
  added: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addedText: { flex: 1, ...Type.label, color: Closet.oliveInk },
  viewCart: { ...Type.label, color: Closet.ink, textDecorationLine: 'underline' },
  buttons: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, paddingHorizontal: 8 },
});
