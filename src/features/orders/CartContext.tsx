import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { useAuth } from '@/features/auth/AuthContext';
import { fetchActiveCatalog } from '@/features/catalog/api';
import type { CatalogProduct } from '@/features/catalog/types';
import type { OrderSource } from '@/lib/database.types';

import {
  addLine,
  cartLineKey,
  cartTotalCents,
  readCart,
  withoutBought,
  type BoughtLine,
  type CartItem,
} from './cart';
import { fetchCheckoutStatus } from './checkoutApi';

export type { CartItem } from './cart';

type CartContextValue = {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  addToCart: (product: CatalogProduct, options: { size: string | null; source: OrderSource }) => void;
  updateQuantity: (key: string, quantity: number) => void;
  setSize: (key: string, size: string) => void;
  removeFromCart: (key: string) => void;
  /** Reads today's prices and drops products that are gone. */
  refreshCart: () => Promise<void>;
  /** Remembers what is being paid for, in case the app closes before it is confirmed. */
  startPayment: (checkoutId: string) => Promise<void>;
  /** The payment still waiting for an answer, if there is one. */
  pendingPayment: () => Promise<string | null>;
  /** The payment was confirmed (its lines leave the cart) or is over (they stay). */
  endPayment: (paid: boolean) => Promise<void>;
};

const CartContext = createContext<CartContextValue>({
  items: [],
  itemCount: 0,
  subtotal: 0,
  addToCart: () => undefined,
  updateQuantity: () => undefined,
  setSize: () => undefined,
  removeFromCart: () => undefined,
  refreshCart: async () => undefined,
  startPayment: async () => undefined,
  pendingPayment: async () => null,
  endPayment: async () => undefined,
});

/** Each account has its own cart on this phone. */
const cartKey = (userId: string) => `closette:cart:${userId}`;
const paymentKey = (userId: string) => `closette:payment:${userId}`;

type PendingPayment = { checkoutId: string; lines: BoughtLine[] };

async function readPayment(userId: string): Promise<PendingPayment | null> {
  try {
    const raw = await AsyncStorage.getItem(paymentKey(userId));
    const value = raw ? (JSON.parse(raw) as Partial<PendingPayment>) : null;
    return typeof value?.checkoutId === 'string' && Array.isArray(value.lines)
      ? (value as PendingPayment)
      : null;
  } catch {
    return null;
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [items, setItems] = useState<CartItem[]>([]);
  /** Whose saved cart is in `items`. Nothing is saved before it has been read. */
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  const refreshCart = useCallback(async () => {
    const catalog = await fetchActiveCatalog().catch(() => null);
    if (!catalog) return;
    const current = new Map(catalog.map((product) => [product.id, product]));
    setItems((prev) =>
      prev.flatMap((entry) => {
        const product = current.get(entry.product.id);
        return product ? [{ ...entry, product }] : [];
      }),
    );
  }, []);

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
      setItems((added) => added.reduce(addLine, saved));
      setLoadedFor(userId);

      // The app closed while a payment was being confirmed: find out how it ended,
      // so nobody pays twice for the same cart.
      const payment = await readPayment(userId);
      if (payment) {
        const status = await fetchCheckoutStatus(payment.checkoutId).catch(() => null);
        if (cancelled) return;
        if (status === 'paid') setItems((prev) => withoutBought(prev, payment.lines));
        if (status === 'paid' || status === 'closed') {
          await AsyncStorage.removeItem(paymentKey(userId)).catch(() => undefined);
        }
      }
      // Prices may have changed since, and products may be gone.
      if (saved.length && !cancelled) await refreshCart();
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, refreshCart]);

  useEffect(() => {
    if (!userId || loadedFor !== userId) return;
    void (
      items.length
        ? AsyncStorage.setItem(cartKey(userId), JSON.stringify(items))
        : AsyncStorage.removeItem(cartKey(userId))
    ).catch(() => undefined);
  }, [items, userId, loadedFor]);

  const addToCart = useCallback<CartContextValue['addToCart']>((product, { size, source }) => {
    setItems((prev) => addLine(prev, { product, size, source, quantity: 1 }));
  }, []);

  const updateQuantity = useCallback((key: string, quantity: number) => {
    setItems((prev) =>
      quantity <= 0
        ? prev.filter((entry) => cartLineKey(entry) !== key)
        : prev.map((entry) =>
            cartLineKey(entry) === key ? { ...entry, quantity: Math.min(99, Math.floor(quantity)) } : entry,
          ),
    );
  }, []);

  const setSize = useCallback((key: string, size: string) => {
    setItems((prev) => {
      const line = prev.find((entry) => cartLineKey(entry) === key);
      if (!line) return prev;
      return addLine(
        prev.filter((entry) => entry !== line),
        { ...line, size },
      );
    });
  }, []);

  const removeFromCart = useCallback((key: string) => {
    setItems((prev) => prev.filter((entry) => cartLineKey(entry) !== key));
  }, []);

  const startPayment = useCallback(
    async (checkoutId: string) => {
      if (!userId) return;
      const lines = items.map((entry) => ({ key: cartLineKey(entry), quantity: entry.quantity }));
      await AsyncStorage.setItem(paymentKey(userId), JSON.stringify({ checkoutId, lines })).catch(() => undefined);
    },
    [items, userId],
  );

  const pendingPayment = useCallback(
    async () => (userId ? ((await readPayment(userId))?.checkoutId ?? null) : null),
    [userId],
  );

  const endPayment = useCallback(
    async (paid: boolean) => {
      if (!userId) return;
      const payment = await readPayment(userId);
      if (paid && payment) setItems((prev) => withoutBought(prev, payment.lines));
      await AsyncStorage.removeItem(paymentKey(userId)).catch(() => undefined);
    },
    [userId],
  );

  const itemCount = useMemo(() => items.reduce((sum, entry) => sum + entry.quantity, 0), [items]);
  const subtotal = useMemo(() => cartTotalCents(items) / 100, [items]);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      itemCount,
      subtotal,
      addToCart,
      updateQuantity,
      setSize,
      removeFromCart,
      refreshCart,
      startPayment,
      pendingPayment,
      endPayment,
    }),
    [
      items,
      itemCount,
      subtotal,
      addToCart,
      updateQuantity,
      setSize,
      removeFromCart,
      refreshCart,
      startPayment,
      pendingPayment,
      endPayment,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  return useContext(CartContext);
}
