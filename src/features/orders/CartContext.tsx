import { createContext, useCallback, useContext, useMemo, useState } from 'react';

import { effectivePrice } from '@/features/catalog/sale';
import type { CatalogProduct } from '@/features/catalog/types';

export type CartItem = {
  product: CatalogProduct;
  quantity: number;
};

type CartContextValue = {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  addToCart: (product: CatalogProduct, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextValue>({
  items: [],
  itemCount: 0,
  subtotal: 0,
  addToCart: () => undefined,
  updateQuantity: () => undefined,
  removeFromCart: () => undefined,
  clearCart: () => undefined,
});

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);

  const addToCart = useCallback((product: CatalogProduct, quantity = 1) => {
    const qty = Math.max(1, Math.min(99, Math.floor(quantity) || 1));
    setItems((prev) => {
      const idx = prev.findIndex((entry) => entry.product.id === product.id);
      if (idx === -1) {
        return [...prev, { product, quantity: qty }];
      }
      return prev.map((entry, i) =>
        i === idx
          ? { product, quantity: Math.min(99, entry.quantity + qty) }
          : entry,
      );
    });
  }, []);

  const updateQuantity = useCallback((productId: string, quantity: number) => {
    if (quantity <= 0) {
      setItems((prev) => prev.filter((entry) => entry.product.id !== productId));
      return;
    }
    const clamped = Math.max(1, Math.min(99, Math.floor(quantity)));
    setItems((prev) =>
      prev.map((entry) =>
        entry.product.id === productId ? { ...entry, quantity: clamped } : entry,
      ),
    );
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setItems((prev) => prev.filter((entry) => entry.product.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const itemCount = useMemo(
    () => items.reduce((sum, entry) => sum + entry.quantity, 0),
    [items],
  );

  const subtotal = useMemo(
    () =>
      items.reduce((sum, entry) => {
        const unit = effectivePrice(entry.product) ?? 0;
        return sum + unit * entry.quantity;
      }, 0),
    [items],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      itemCount,
      subtotal,
      addToCart,
      updateQuantity,
      removeFromCart,
      clearCart,
    }),
    [items, itemCount, subtotal, addToCart, updateQuantity, removeFromCart, clearCart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  return useContext(CartContext);
}
