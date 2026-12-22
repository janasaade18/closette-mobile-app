import { useState } from 'react';
import {
  ActivityIndicator,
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
import { useCart } from '@/features/orders/CartContext';
import { formatCurrency, placeProductOrder } from '@/features/orders/ordersApi';

type Step = 'cart' | 'checkout' | 'done';

export default function CartScreen() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const { items, itemCount, subtotal, updateQuantity, removeFromCart, clearCart } = useCart();

  const [step, setStep] = useState<Step>('cart');
  const [customerName, setCustomerName] = useState(profile?.display_name ?? '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerLocation, setCustomerLocation] = useState(profile?.location ?? '');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [placedSummary, setPlacedSummary] = useState<{ count: number; total: number } | null>(
    null,
  );

  const openCheckout = () => {
    setCustomerName((prev) => prev || profile?.display_name || '');
    setCustomerLocation((prev) => prev || profile?.location || '');
    setError(null);
    setStep('checkout');
  };

  const handleConfirmPurchase = async () => {
    if (items.length === 0) return;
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
      let total = 0;
      let count = 0;
      for (const entry of items) {
        const order = await placeProductOrder({
          productId: entry.product.id,
          quantity: entry.quantity,
          customerName,
          customerPhone,
          customerLocation,
          customerEmail: user?.email ?? null,
          notes,
        });
        total += Number(order.total_amount) || 0;
        count += order.quantity;
      }
      setPlacedSummary({ count, total });
      clearCart();
      setStep('done');
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          onPress={() => {
            if (step === 'checkout') {
              setStep('cart');
              return;
            }
            router.back();
          }}
          style={styles.back}>
          <SymbolView
            name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }}
            tintColor={Colors.light.primary}
            size={20}
          />
          <Text style={styles.backText}>{step === 'checkout' ? 'Back to cart' : 'Back'}</Text>
        </Pressable>

        <Text style={styles.title}>
          {step === 'cart' ? 'Your cart' : step === 'checkout' ? 'Checkout' : 'Order confirmed'}
        </Text>

        {step === 'done' ? (
          <View style={styles.doneCard}>
            <Text style={styles.doneTitle}>Thank you for your order!</Text>
            <Text style={styles.doneBody}>
              We placed {placedSummary?.count ?? 0}{' '}
              {placedSummary?.count === 1 ? 'item' : 'items'} totaling{' '}
              {formatCurrency(placedSummary?.total ?? 0)}. The brand and Closette team have been
              notified and you can track your status anytime in Order history.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/orders')}
              style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>View order history</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/shop')}
              style={styles.secondaryBtn}>
              <Text style={styles.secondaryBtnText}>Continue shopping</Text>
            </Pressable>
          </View>
        ) : items.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>Your cart is empty</Text>
            <Text style={styles.emptyBody}>
              Tap Add to cart on any product in Shop to build your order.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.replace('/shop')}
              style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>Browse Shop</Text>
            </Pressable>
          </View>
        ) : step === 'cart' ? (
          <>
            <View style={styles.list}>
              {items.map((entry) => {
                const unit = effectivePrice(entry.product) ?? 0;
                return (
                  <View key={entry.product.id} style={styles.itemCard}>
                    {entry.product.imageUrl ? (
                      <Image
                        source={{ uri: entry.product.imageUrl }}
                        style={styles.thumb}
                        contentFit="cover"
                      />
                    ) : (
                      <View style={styles.thumb} />
                    )}
                    <View style={styles.itemCopy}>
                      <Text style={styles.itemName} numberOfLines={1}>
                        {entry.product.name}
                      </Text>
                      <Text style={styles.itemBrand} numberOfLines={1}>
                        {entry.product.brandName} · {formatCurrency(unit)}
                      </Text>
                      <View style={styles.qtyRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Decrease quantity of ${entry.product.name}`}
                          onPress={() => updateQuantity(entry.product.id, entry.quantity - 1)}
                          style={styles.qtyBtn}>
                          <Text style={styles.qtyBtnText}>−</Text>
                        </Pressable>
                        <Text style={styles.qtyValue}>{entry.quantity}</Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Increase quantity of ${entry.product.name}`}
                          onPress={() => updateQuantity(entry.product.id, entry.quantity + 1)}
                          style={styles.qtyBtn}>
                          <Text style={styles.qtyBtnText}>+</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => removeFromCart(entry.product.id)}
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
              <Pressable
                accessibilityRole="button"
                onPress={openCheckout}
                style={styles.primaryBtn}>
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
              placeholder="Size, color, or delivery notes (optional)"
              placeholderTextColor={Colors.light.textSecondary}
              style={styles.input}
            />

            <View style={styles.reviewBox}>
              <Text style={styles.sectionHeading}>Order summary ({itemCount})</Text>
              {items.map((entry) => {
                const unit = effectivePrice(entry.product) ?? 0;
                return (
                  <View key={entry.product.id} style={styles.reviewLine}>
                    <Text style={styles.reviewItem} numberOfLines={1}>
                      {entry.quantity} × {entry.product.name}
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

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <Pressable
              accessibilityRole="button"
              disabled={submitting}
              onPress={() => void handleConfirmPurchase()}
              style={[styles.primaryBtn, submitting && styles.disabled]}>
              {submitting ? (
                <ActivityIndicator color={Colors.light.onPrimary} size="small" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  Confirm &amp; place order · {formatCurrency(subtotal)}
                </Text>
              )}
            </Pressable>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.light.canvas },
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
