import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/AuthContext';
import { fetchActiveCatalog } from '@/features/catalog/api';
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

/** Each account has its own cart on this phone. */
const cartKey = (userId: string) => `closette:cart:${userId}`;

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<CartItem[]>([]);
  /** Whose saved cart is in `items`. Nothing is saved before it has been read. */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  useEffect(() => {
    setItems([]);
    setLoadedFor(null);
    if (!userId) return;
    let cancelled = false;
    void (async () => {
      const raw = await AsyncStorage.getItem(cartKey(userId)).catch(() => null);
      if (cancelled) return;
      const saved = readCart(raw);
      // Keep anything added while the saved cart was loading.
      setItems((added) => [
        ...saved.filter((entry) => !added.some((item) => item.product.id === entry.product.id)),
        ...added,
      ]);
      setLoadedFor(userId);
      if (!saved.length) return;
      // Prices may have changed since, and products may be gone.
      const savedIds = new Set(saved.map((entry) => entry.product.id));
      const catalog = await fetchActiveCatalog().catch(() => null);
      if (cancelled || !catalog) return;
      const current = new Map(catalog.map((product) => [product.id, product]));
      setItems((prev) =>
        prev.flatMap((entry) => {
          const product = current.get(entry.product.id);
          if (product) return [{ ...entry, product }];
          return savedIds.has(entry.product.id) ? [] : [entry];
        }),
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (!userId || loadedFor !== userId) return;
    void (
      items.length
        ? AsyncStorage.setItem(cartKey(userId), JSON.stringify(items))
        : AsyncStorage.removeItem(cartKey(userId))
    ).catch(() => undefined);
  }, [items, userId, loadedFor]);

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

/** The saved cart, without anything that can't be read. */
export function readCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<CartItem>[]).filter(
      (entry): entry is CartItem =>
        typeof entry?.product?.id === 'string' && Number.isInteger(entry.quantity) && (entry.quantity ?? 0) > 0,
    );
  } catch {
    return [];
  }
}
