import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { Colors, Typeface } from '@/constants/theme';
import { useCart } from '@/features/orders/CartContext';

export function FloatingCartButton({ bottom = 108 }: { bottom?: number }) {
  const router = useRouter();
  const { itemCount } = useCart();

  if (itemCount <= 0) return null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open cart with ${itemCount} ${itemCount === 1 ? 'item' : 'items'}`}
      onPress={() => router.push('/cart')}
      style={({ pressed }) => [
        styles.fab,
        { bottom },
        pressed && styles.fabPressed,
      ]}>
      <SymbolView
        name={{ ios: 'bag.fill', android: 'shopping_bag', web: 'shopping_bag' }}
        tintColor={Colors.light.onPrimary}
        size={22}
      />
      <View style={styles.badge}>
        <Text style={styles.badgeText}>{itemCount > 99 ? '99+' : itemCount}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.light.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#12263F',
    shadowOpacity: 0.28,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
    zIndex: 40,
  },
  fabPressed: {
    transform: [{ scale: 0.94 }],
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    backgroundColor: '#E15241',
    borderWidth: 2,
    borderColor: Colors.light.canvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: Typeface.bodyStrong,
    fontSize: 11,
    color: '#FFFFFF',
  },
});
