import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { IconButton, Icons } from '@/components/closet';
import { Closet, Surface, Type } from '@/constants/theme';
import { useCart } from '@/features/orders/CartContext';

/** The bag at the top of a page, with how many things are in it. */
export function CartButton({ hideWhenEmpty = false }: { hideWhenEmpty?: boolean }) {
  const router = useRouter();
  const { itemCount } = useCart();
  if (hideWhenEmpty && itemCount <= 0) return null;
  return (
    <View>
      <IconButton icon={Icons.bag} label={`Open cart (${itemCount} items)`} onPress={() => router.push('/cart')} />
      {itemCount > 0 ? (
        <View pointerEvents="none" style={styles.badge}>
          <Text style={styles.count}>{itemCount > 99 ? '99+' : itemCount}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
    ...Surface.brass,
  },
  count: { ...Type.tiny, color: Closet.ink },
});
