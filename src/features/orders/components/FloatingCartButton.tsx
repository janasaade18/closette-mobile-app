import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SymbolView } from 'expo-symbols';

import { Closet, Shadow, Surface, Type } from '@/constants/theme';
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
        tintColor={Closet.ink}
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
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 40,
    ...Surface.brass,
    ...Shadow.large,
  },
  fabPressed: { transform: [{ scale: 0.94 }] },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 22,
    height: 22,
    paddingHorizontal: 5,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Closet.ivory,
  },
  badgeText: { ...Type.tiny, color: Closet.ink },
});
