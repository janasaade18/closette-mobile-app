import { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClosetButton, ClosetField, EmptyHangers, Hook, HookLoader, ShelfRow, TopBar } from '@/components/closet';
import { Closet, PageGutter, Surface, Type } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { effectivePrice } from '@/features/catalog/sale';
import { cartLineKey, cartTotalCents, needsSize } from '@/features/orders/cart';
import { useCart } from '@/features/orders/CartContext';
import { createCheckout, waitForPayment } from '@/features/orders/checkoutApi';
import { formatCurrency } from '@/features/orders/ordersApi';
import { payInSheet } from '@/features/orders/paymentSheet';
import { sizeLabel } from '@/features/shop/sizeLabel';

/**
 * confirming: the card form is done and we are asking our server whether it was paid.
 * slow: the server doesn't know yet.
 */
type Step = 'cart' | 'checkout' | 'confirming' | 'slow' | 'done';

const NOT_PAID = 'Payment not finished. Nothing was charged.';

const TITLES: Record<Step, string> = {
  cart: 'Your cart',
  checkout: 'Checkout',
  confirming: 'Confirming payment…',
  slow: 'Almost there',
  done: '',
};

export default function CartScreen() {
  const router = useRouter();
  const { profile } = useAuth();
  const {
    items,
    itemCount,
    subtotal,
    updateQuantity,
    setSize,
    removeFromCart,
    refreshCart,
    startPayment,
    pendingPayment,
    endPayment,
  } = useCart();

  const [step, setStep] = useState<Step>('cart');
  const [customerName, setCustomerName] = useState(profile?.display_name ?? '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerLocation, setCustomerLocation] = useState(profile?.location ?? '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** What was just bought. The cart is empty by the time we say thank you. */
  const [bought, setBought] = useState<{ id: string; imageUrl: string }[]>([]);
  const checkoutId = useRef<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const confirmPayment = useCallback(
    async (id: string) => {
      checkoutId.current = id;
      setStep('confirming');
      const status = await waitForPayment(id);
      if (status === 'paid') await endPayment(true);
      if (status === 'closed') await endPayment(false);
      if (!alive.current) return;
      if (status === 'open' || status === 'closed') setError(NOT_PAID);
      setStep(status === 'paid' ? 'done' : status === 'confirming' ? 'slow' : 'checkout');
    },
    [endPayment],
  );

  // Coming back to the cart while a payment is still being confirmed.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const id = await pendingPayment();
      if (!id || cancelled) return;
      const status = await waitForPayment(id, { tries: 1 });
      if (status === 'paid' || status === 'closed') await endPayment(status === 'paid');
      if (cancelled) return;
      if (status === 'paid') setStep('done');
      if (status === 'confirming') {
        checkoutId.current = id;
        setStep('slow');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pendingPayment, endPayment]);

  const openCheckout = () => {
    if (items.some(needsSize)) {
      setError('Choose a size for each item first.');
      return;
    }
    setCustomerName((prev) => prev || profile?.display_name || '');
    setCustomerLocation((prev) => prev || profile?.location || '');
    setError(null);
    setStep('checkout');
  };

  const placeOrder = async () => {
    if (items.length === 0 || submitting) return;
    if (!customerName.trim()) {
      setError('Enter your full name.');
      return;
    }
    if (customerPhone.trim().length < 3) {
      setError('Enter a valid phone number.');
      return;
    }
    if (customerLocation.trim().length < 2) {
      setError('Enter your delivery location.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const started = await createCheckout({
        items: items.map((entry) => ({
          productId: entry.product.id,
          size: entry.size,
          quantity: entry.quantity,
          source: entry.source,
        })),
        customer: { name: customerName, phone: customerPhone, location: customerLocation, notes },
        expectedCents: cartTotalCents(items),
      });
      if (started.kind === 'problems') {
        setError(`${started.messages.join(' ')} Nothing was charged.`);
        setStep('cart');
        return;
      }
      if (started.kind === 'price_changed') {
        await refreshCart();
        setError('A price changed since you added it. Check the new total. Nothing was charged.');
        setStep('cart');
        return;
      }
      if (started.kind === 'already_paying') {
        await confirmPayment(started.checkoutId);
        return;
      }
      setBought(
        items.flatMap((entry) =>
          entry.product.imageUrl ? [{ id: cartLineKey(entry), imageUrl: entry.product.imageUrl }] : [],
        ),
      );
      await startPayment(started.checkoutId);
      const result = await payInSheet({
        clientSecret: started.clientSecret,
        publishableKey: started.publishableKey,
        customerName: customerName.trim(),
      });
      if (result.paid) {
        await confirmPayment(started.checkoutId);
        return;
      }
      // Closed or failed. Ask once anyway, in case it went through at the last second.
      const status = await waitForPayment(started.checkoutId, { tries: 1 });
      if (status === 'paid') {
        await endPayment(true);
        setStep('done');
        return;
      }
      if (status === 'closed') await endPayment(false);
      // An error with no answer from the server: we can't say it wasn't charged.
      if (status === 'confirming' && result.message) {
        checkoutId.current = started.checkoutId;
        setStep('slow');
        return;
      }
      setError(result.message ? `${result.message} Nothing was charged.` : NOT_PAID);
    } catch (err) {
      setError(authErrorMessage(err));
      setStep('checkout');
    } finally {
      setSubmitting(false);
    }
  };

  const goBack = () => {
    if (step === 'checkout') {
      setError(null);
      setStep('cart');
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace('/shop');
  };

  const firstName = customerName.trim().split(' ')[0];

  return (
    <SafeAreaView style={styles.room} edges={['top', 'left', 'right']}>
      <TopBar title={TITLES[step]} onBack={step === 'confirming' ? undefined : goBack} close={step === 'done'} />
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}>
          {step === 'confirming' ? (
            <HookLoader
              title="Confirming payment…"
              body="This usually takes a few seconds. Keep this page open."
              style={styles.wait}
            />
          ) : step === 'slow' ? (
            <View style={styles.center}>
              <Hook size={64} />
              <Text style={styles.bigTitle}>We’re still confirming your payment</Text>
              <Text style={styles.centerText}>
                You don’t need to pay again. Your order will show in Order history as soon as it’s confirmed.
              </Text>
              <ClosetButton
                label="Check again"
                onPress={() => {
                  if (checkoutId.current) void confirmPayment(checkoutId.current);
                }}
                style={[styles.wide, styles.firstButton]}
              />
              <ClosetButton
                label="View order history"
                kind="line"
                onPress={() => router.replace('/orders')}
                style={styles.wide}
              />
            </View>
          ) : step === 'done' ? (
            <View style={styles.center}>
              {bought.length ? (
                <ShelfRow style={styles.wide}>
                  <View style={styles.bought}>
                    {bought.slice(0, 3).map((item) => (
                      <Image
                        key={item.id}
                        source={{ uri: item.imageUrl }}
                        style={styles.boughtImage}
                        contentFit="contain"
                      />
                    ))}
                  </View>
                </ShelfRow>
              ) : null}
              <Hook size={56} />
              <Text style={styles.bigTitle}>{firstName ? `Thank you, ${firstName}` : 'Thank you'}</Text>
              <Text style={styles.centerText}>
                Your payment is confirmed and the brand has your order. Follow it in Order history.
              </Text>
              <ClosetButton
                label="View order history"
                onPress={() => router.replace('/orders')}
                style={[styles.wide, styles.firstButton]}
              />
              <ClosetButton
                label="Continue shopping"
                kind="line"
                onPress={() => router.replace('/shop')}
                style={styles.wide}
              />
            </View>
          ) : items.length === 0 ? (
            <View style={styles.center}>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <EmptyHangers count={3} lit={1} onNavy />
              <Text style={styles.bigTitle}>Your cart is empty</Text>
              <Text style={styles.centerText}>Tap Add to cart on anything in the shop.</Text>
              <ClosetButton
                label="Browse the shop"
                onPress={() => router.replace('/shop')}
                style={[styles.wide, styles.firstButton]}
              />
            </View>
          ) : step === 'cart' ? (
            <>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              {items.map((entry) => {
                const unit = effectivePrice(entry.product) ?? 0;
                const key = cartLineKey(entry);
                const askSize = needsSize(entry);
                return (
                  <View key={key} style={styles.card}>
                    <View style={styles.thumb}>
                      {entry.product.imageUrl ? (
                        <Image source={{ uri: entry.product.imageUrl }} style={styles.thumbImage} contentFit="contain" />
                      ) : null}
                    </View>
                    <View style={styles.words}>
                      <View style={styles.nameRow}>
                        <Text style={styles.name} numberOfLines={2}>
                          {entry.product.name}
                        </Text>
                        <Text style={styles.price}>{formatCurrency(unit * entry.quantity)}</Text>
                      </View>
                      <Text style={styles.meta} numberOfLines={1}>
                        {[
                          entry.product.brandName,
                          entry.size && !askSize ? `Size ${sizeLabel(entry.size)}` : null,
                          entry.quantity > 1 ? `${formatCurrency(unit)} each` : null,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </Text>
                      {askSize ? (
                        <>
                          <Text style={styles.sizeAsk}>
                            {entry.size ? `${sizeLabel(entry.size)} is gone. Choose another size` : 'Choose a size'}
                          </Text>
                          <View style={styles.sizeRow}>
                            {entry.product.sizes.map((size) => (
                              <Pressable
                                key={size}
                                accessibilityRole="button"
                                accessibilityLabel={`Size ${sizeLabel(size)} for ${entry.product.name}`}
                                onPress={() => {
                                  setError(null);
                                  setSize(key, size);
                                }}
                                style={styles.size}>
                                <Text style={styles.sizeText}>{sizeLabel(size)}</Text>
                              </Pressable>
                            ))}
                          </View>
                        </>
                      ) : null}
                      <View style={styles.quantityRow}>
                        <View style={styles.quantity}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Decrease quantity of ${entry.product.name}`}
                            hitSlop={6}
                            onPress={() => updateQuantity(key, entry.quantity - 1)}
                            style={styles.quantityButton}>
                            <Text style={styles.quantityText}>−</Text>
                          </Pressable>
                          <Text style={styles.quantityText}>{entry.quantity}</Text>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Increase quantity of ${entry.product.name}`}
                            hitSlop={6}
                            onPress={() => updateQuantity(key, entry.quantity + 1)}
                            style={styles.quantityButton}>
                            <Text style={styles.quantityText}>+</Text>
                          </Pressable>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${entry.product.name}`}
                          hitSlop={8}
                          onPress={() => removeFromCart(key)}>
                          <Text style={styles.remove}>Remove</Text>
                        </Pressable>
                      </View>
                    </View>
                  </View>
                );
              })}
              <View style={styles.total}>
                <Text style={styles.totalLabel}>
                  Total, {itemCount} {itemCount === 1 ? 'item' : 'items'}
                </Text>
                <Text style={styles.totalValue}>{formatCurrency(subtotal)}</Text>
              </View>
              <ClosetButton label="Proceed to checkout" onPress={openCheckout} />
            </>
          ) : (
            <>
              <Text accessibilityRole="header" style={styles.heading}>
                Delivery details
              </Text>
              <ClosetField label="Full name" value={customerName} onChangeText={setCustomerName} autoComplete="name" />
              <ClosetField
                label="Phone number (WhatsApp)"
                value={customerPhone}
                onChangeText={setCustomerPhone}
                keyboardType="phone-pad"
                autoComplete="tel"
              />
              <ClosetField
                label="Delivery address"
                value={customerLocation}
                onChangeText={setCustomerLocation}
                placeholder="Street, building, floor, city"
              />
              <ClosetField
                label="Delivery notes (optional)"
                value={notes}
                onChangeText={setNotes}
                placeholder="Call before you arrive"
              />

              <View style={styles.summary}>
                {items.map((entry) => {
                  const unit = effectivePrice(entry.product) ?? 0;
                  return (
                    <View key={cartLineKey(entry)} style={styles.line}>
                      <Text style={styles.lineName} numberOfLines={1}>
                        {entry.quantity} × {entry.product.name}
                        {entry.size ? `, ${sizeLabel(entry.size)}` : ''}
                      </Text>
                      <Text style={styles.lineName}>{formatCurrency(unit * entry.quantity)}</Text>
                    </View>
                  );
                })}
                <View style={[styles.line, styles.lineTotal]}>
                  <Text style={styles.name}>Total</Text>
                  <Text style={styles.totalValue}>{formatCurrency(subtotal)}</Text>
                </View>
              </View>

              <Text style={styles.testNote}>Test payment, no real money</Text>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <ClosetButton
                label={`Place order, ${formatCurrency(subtotal)}`}
                busy={submitting}
                disabled={submitting}
                onPress={() => void placeOrder()}
              />
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  room: { flex: 1, ...Surface.room },
  fill: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: PageGutter, paddingTop: 8, paddingBottom: 48, gap: 16 },
  wait: { flex: 1, minHeight: 320 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingBottom: 24 },
  wide: { alignSelf: 'stretch' },
  firstButton: { marginTop: 16 },
  bigTitle: { ...Type.title, color: Closet.ivory, textAlign: 'center', marginTop: 8 },
  centerText: { ...Type.body, color: Closet.muted, textAlign: 'center' },
  bought: { height: 170, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 12, padding: 14 },
  boughtImage: { flex: 1, maxWidth: 120, height: '100%' },
  error: {
    ...Type.small,
    color: Closet.ivory,
    alignSelf: 'stretch',
    overflow: 'hidden',
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Closet.rust,
    backgroundColor: Closet.rustTint,
  },
  card: {
    flexDirection: 'row',
    gap: 14,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Closet.edge,
    ...Surface.drawer,
  },
  thumb: { width: 84, height: 96, borderRadius: 12, padding: 7, backgroundColor: Closet.lining },
  thumbImage: { width: '100%', height: '100%' },
  words: { flex: 1, gap: 4 },
  nameRow: { flexDirection: 'row', gap: 10 },
  name: { flex: 1, ...Type.label, color: Closet.ivory },
  price: { ...Type.label, color: Closet.brassLight },
  meta: { ...Type.small, color: Closet.muted },
  sizeAsk: { ...Type.smallBold, color: Closet.brassLight },
  sizeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  size: {
    minWidth: 42,
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.ivory,
  },
  sizeText: { ...Type.smallBold, color: Closet.ink },
  quantityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 6 },
  quantity: {
    height: 36,
    borderRadius: 18,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Closet.night,
  },
  quantityButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  quantityText: { ...Type.label, color: Closet.ivory },
  remove: { ...Type.smallBold, color: Closet.rust },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: Closet.edge,
  },
  totalLabel: { ...Type.body, color: Closet.muted },
  totalValue: { ...Type.title, color: Closet.ivory },
  heading: { ...Type.heading, color: Closet.ivory },
  summary: { gap: 10, padding: 16, borderRadius: 18, borderWidth: 1, borderColor: Closet.edge, ...Surface.drawer },
  line: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  lineName: { flexShrink: 1, ...Type.body, color: Closet.ivory },
  lineTotal: { paddingTop: 12, borderTopWidth: 1, borderTopColor: Closet.edge },
  testNote: { ...Type.tiny, color: Closet.brass, textAlign: 'center' },
});
