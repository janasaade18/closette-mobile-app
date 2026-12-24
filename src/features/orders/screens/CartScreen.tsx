import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Colors, PageGutter, Typeface } from '@/constants/theme';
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
  done: 'Order confirmed',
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
    // Otherwise the keyboard stays attached to a field here while the card form opens on top.
    Keyboard.dismiss();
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

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {step !== 'confirming' ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={goBack} style={styles.back}>
              <SymbolView
                name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
                tintColor={Colors.light.primary}
                size={20}
              />
              <Text style={styles.backText}>
                {step === 'checkout' ? 'Back to cart' : 'Back'}
              </Text>
            </Pressable>
          ) : null}

          <Text style={styles.title}>{TITLES[step]}</Text>

          {step === 'confirming' ? (
            <View style={styles.waitCard}>
              <ActivityIndicator color={Colors.light.primary} />
              <Text style={[styles.emptyBody, styles.centerText]}>
                This usually takes a few seconds. Keep this page open.
              </Text>
            </View>
          ) : step === 'slow' ? (
            <View style={styles.waitCard}>
              <Text style={styles.emptyTitle}>We’re still confirming your payment</Text>
              <Text style={styles.emptyBody}>
                You don’t need to pay again. Your order will show in Order history as soon as it’s confirmed.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (checkoutId.current) void confirmPayment(checkoutId.current);
                }}
                style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Check again</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.replace('/orders')} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>View order history</Text>
              </Pressable>
            </View>
          ) : step === 'done' ? (
            <View style={styles.doneCard}>
              <Text style={styles.doneTitle}>Thank you for your order!</Text>
              <Text style={styles.doneBody}>
                Your payment is confirmed and the brand has your order. Follow it in Order history.
              </Text>
              <Pressable accessibilityRole="button" onPress={() => router.replace('/orders')} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>View order history</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => router.replace('/shop')} style={styles.secondaryBtn}>
                <Text style={styles.secondaryBtnText}>Continue shopping</Text>
              </Pressable>
            </View>
          ) : items.length === 0 ? (
            <View style={styles.emptyCard}>
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
              <Text style={styles.emptyTitle}>Your cart is empty</Text>
              <Text style={styles.emptyBody}>Tap Add to cart on any product in Shop to build your order.</Text>
              <Pressable accessibilityRole="button" onPress={() => router.replace('/shop')} style={styles.primaryBtn}>
                <Text style={styles.primaryBtnText}>Browse Shop</Text>
              </Pressable>
            </View>
          ) : step === 'cart' ? (
            <>
              {error ? <Text style={styles.errorText}>{error}</Text> : null}
              <View style={styles.list}>
                {items.map((entry) => {
                  const unit = effectivePrice(entry.product) ?? 0;
                  const key = cartLineKey(entry);
                  const askSize = needsSize(entry);
                  return (
                    <View key={key} style={styles.itemCard}>
                      {entry.product.imageUrl ? (
                        <Image source={{ uri: entry.product.imageUrl }} style={styles.thumb} contentFit="cover" />
                      ) : (
                        <View style={styles.thumb} />
                      )}
                      <View style={styles.itemCopy}>
                        <Text style={styles.itemName} numberOfLines={1}>
                          {entry.product.name}
                        </Text>
                        <Text style={styles.itemBrand} numberOfLines={1}>
                          {[
                            entry.product.brandName,
                            entry.size && !askSize ? `Size ${sizeLabel(entry.size)}` : null,
                            formatCurrency(unit),
                          ]
                            .filter(Boolean)
                            .join(' · ')}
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
                                  style={styles.sizeChip}>
                                  <Text style={styles.sizeChipText}>{sizeLabel(size)}</Text>
                                </Pressable>
                              ))}
                            </View>
                          </>
                        ) : null}
                        <View style={styles.qtyRow}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Decrease quantity of ${entry.product.name}`}
                            onPress={() => updateQuantity(key, entry.quantity - 1)}
                            style={styles.qtyBtn}>
                            <Text style={styles.qtyBtnText}>−</Text>
                          </Pressable>
                          <Text style={styles.qtyValue}>{entry.quantity}</Text>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Increase quantity of ${entry.product.name}`}
                            onPress={() => updateQuantity(key, entry.quantity + 1)}
                            style={styles.qtyBtn}>
                            <Text style={styles.qtyBtnText}>+</Text>
                          </Pressable>
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => removeFromCart(key)}
                            style={styles.removeBtn}>
                            <Text style={styles.removeBtnText}>Remove</Text>
                          </Pressable>
                        </View>
                      </View>
                      <Text style={styles.lineTotal}>{formatCurrency(unit * entry.quantity)}</Text>
                    </View>
                  );
                })}
              </View>

              <View style={styles.summaryCard}>
                <View style={styles.summaryLine}>
                  <Text style={styles.summaryLabel}>Items ({itemCount})</Text>
                  <Text style={styles.summaryValue}>{formatCurrency(subtotal)}</Text>
                </View>
                <View style={styles.summaryLine}>
                  <Text style={styles.summaryTotalLabel}>Total</Text>
                  <Text style={styles.summaryTotalValue}>{formatCurrency(subtotal)}</Text>
                </View>
                <Pressable accessibilityRole="button" onPress={openCheckout} style={styles.primaryBtn}>
                  <Text style={styles.primaryBtnText}>Proceed to checkout</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <View style={styles.checkoutCard}>
              <Text style={styles.sectionHeading}>Delivery details</Text>
              <TextInput
                value={customerName}
                onChangeText={setCustomerName}
                placeholder="Full name *"
                placeholderTextColor={Colors.light.textSecondary}
                style={styles.input}
              />
              <TextInput
                value={customerPhone}
                onChangeText={setCustomerPhone}
                placeholder="Phone number (WhatsApp) *"
                placeholderTextColor={Colors.light.textSecondary}
                keyboardType="phone-pad"
                style={styles.input}
              />
              <TextInput
                value={customerLocation}
                onChangeText={setCustomerLocation}
                placeholder="Delivery location / address *"
                placeholderTextColor={Colors.light.textSecondary}
                style={styles.input}
              />
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Delivery notes (optional)"
                placeholderTextColor={Colors.light.textSecondary}
                style={styles.input}
              />

              <View style={styles.reviewBox}>
                <Text style={styles.sectionHeading}>Order summary ({itemCount})</Text>
                {items.map((entry) => {
                  const unit = effectivePrice(entry.product) ?? 0;
                  return (
                    <View key={cartLineKey(entry)} style={styles.reviewLine}>
                      <Text style={styles.reviewItem} numberOfLines={1}>
                        {entry.quantity} × {entry.product.name}
                        {entry.size ? ` · ${sizeLabel(entry.size)}` : ''}
                      </Text>
                      <Text style={styles.reviewPrice}>{formatCurrency(unit * entry.quantity)}</Text>
                    </View>
                  );
                })}
                <View style={styles.reviewTotalLine}>
                  <Text style={styles.summaryTotalLabel}>Total</Text>
                  <Text style={styles.summaryTotalValue}>{formatCurrency(subtotal)}</Text>
                </View>
              </View>

              <Text style={styles.testNote}>Test payment, no real money</Text>
              {error ? <Text style={styles.errorText}>{error}</Text> : null}

              <Pressable
                accessibilityRole="button"
                disabled={submitting}
                onPress={() => void placeOrder()}
                style={[styles.primaryBtn, submitting && styles.disabled]}>
                {submitting ? (
                  <ActivityIndicator color={Colors.light.onPrimary} size="small" />
                ) : (
                  <Text style={styles.primaryBtnText}>Place order · {formatCurrency(subtotal)}</Text>
                )}
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
  fill: { flex: 1 },
  content: { paddingHorizontal: PageGutter, paddingTop: 12, paddingBottom: 48, gap: 14 },
  back: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  backText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  title: { fontFamily: Typeface.display, fontSize: 32, color: Colors.light.primary },
  list: { gap: 12 },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  thumb: { width: 64, height: 64, borderRadius: 14, backgroundColor: Colors.light.softBlue },
  itemCopy: { flex: 1, gap: 4, minWidth: 0 },
  itemName: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  itemBrand: { fontFamily: Typeface.body, fontSize: 13, color: Colors.light.textSecondary },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: { fontFamily: Typeface.bodyStrong, fontSize: 16, color: Colors.light.primary },
  qtyValue: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary, minWidth: 18, textAlign: 'center' },
  sizeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  sizeChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
  },
  sizeChipText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: Colors.light.primary },
  sizeAsk: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#B54708' },
  removeBtn: { marginLeft: 6 },
  removeBtnText: { fontFamily: Typeface.bodyStrong, fontSize: 12, color: '#B42318' },
  lineTotal: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  summaryCard: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 10,
  },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryLabel: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary },
  summaryValue: { fontFamily: Typeface.bodyStrong, fontSize: 14, color: Colors.light.primary },
  summaryTotalLabel: { fontFamily: Typeface.display, fontSize: 20, color: Colors.light.primary },
  summaryTotalValue: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.primary },
  checkoutCard: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  sectionHeading: { fontFamily: Typeface.display, fontSize: 18, color: Colors.light.primary },
  input: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.light.border,
    backgroundColor: Colors.light.canvas,
    paddingHorizontal: 14,
    fontFamily: Typeface.body,
    fontSize: 14,
    color: Colors.light.primary,
  },
  reviewBox: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 8,
  },
  reviewLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  reviewItem: { flex: 1, fontFamily: Typeface.body, fontSize: 13, color: Colors.light.primary },
  reviewPrice: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: Colors.light.primary },
  reviewTotalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: Colors.light.border,
  },
  errorText: { fontFamily: Typeface.bodyStrong, fontSize: 13, color: '#B42318' },
  centerText: { textAlign: 'center' },
  emptyCard: {
    padding: 24,
    borderRadius: 24,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 10,
  },
  emptyTitle: { fontFamily: Typeface.display, fontSize: 22, color: Colors.light.primary },
  emptyBody: { fontFamily: Typeface.body, fontSize: 14, color: Colors.light.textSecondary, lineHeight: 20 },
  testNote: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 13,
    color: '#B54708',
    backgroundColor: '#FEF0C7',
    borderRadius: 12,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 8,
    textAlign: 'center',
  },
  waitCard: {
    padding: 24,
    borderRadius: 24,
    backgroundColor: Colors.light.backgroundElement,
    borderWidth: 1,
    borderColor: Colors.light.border,
    gap: 12,
  },
  doneCard: {
    padding: 24,
    borderRadius: 24,
    backgroundColor: '#ECFDF3',
    borderWidth: 1,
    borderColor: '#ABEFC6',
    gap: 12,
  },
  doneTitle: { fontFamily: Typeface.display, fontSize: 24, color: '#067647' },
  doneBody: { fontFamily: Typeface.body, fontSize: 14, color: '#065F46', lineHeight: 20 },
  primaryBtn: {
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.primary,
    marginTop: 4,
  },
  primaryBtnText: { fontFamily: Typeface.display, fontSize: 16, color: Colors.light.onPrimary },
  secondaryBtn: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.light.canvas,
    borderWidth: 1,
    borderColor: Colors.light.border,
  },
  secondaryBtnText: { fontFamily: Typeface.bodyStrong, fontSize: 15, color: Colors.light.primary },
  disabled: { opacity: 0.6 },
});
