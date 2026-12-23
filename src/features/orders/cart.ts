import { effectivePrice } from '@/features/catalog/sale';
import type { CatalogProduct } from '@/features/catalog/types';
import type { OrderSource } from '@/lib/database.types';

export type CartItem = {
  product: CatalogProduct;
  /** Null when the product has no sizes. */
  size: string | null;
  quantity: number;
  source: OrderSource | null;
};

/** The same product in two sizes is two lines. */
export function cartLineKey(item: { product: { id: string }; size: string | null }): string {
  return `${item.product.id}|${item.size ?? ''}`;
}

export function needsSize(item: Pick<CartItem, 'product' | 'size'>): boolean {
  const sizes = item.product.sizes ?? [];
  return sizes.length > 0 && (!item.size || !sizes.includes(item.size));
}

/** In cents and rounded line by line, exactly as the database does it. */
export function cartTotalCents(items: readonly CartItem[]): number {
  return items.reduce(
    (sum, item) => sum + Math.round((effectivePrice(item.product) ?? 0) * item.quantity * 100),
    0,
  );
}

export function addLine(items: readonly CartItem[], added: CartItem): CartItem[] {
  const key = cartLineKey(added);
  if (!items.some((item) => cartLineKey(item) === key)) return [...items, added];
  return items.map((item) =>
    cartLineKey(item) === key
      ? { ...item, product: added.product, quantity: Math.min(99, item.quantity + added.quantity) }
      : item,
  );
}

export type BoughtLine = { key: string; quantity: number };

/** Takes out what was just paid for. Anything added since stays. */
export function withoutBought(items: readonly CartItem[], bought: readonly BoughtLine[]): CartItem[] {
  return items.flatMap((item) => {
    const line = bought.find((entry) => entry.key === cartLineKey(item));
    if (!line) return [item];
    const quantity = item.quantity - line.quantity;
    return quantity > 0 ? [{ ...item, quantity }] : [];
  });
}

/** The saved cart, without anything that can't be read. */
export function readCart(raw: string | null): CartItem[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<CartItem>[]).flatMap((entry) =>
      typeof entry?.product?.id === 'string' && Number.isInteger(entry.quantity) && (entry.quantity ?? 0) > 0
        ? [
            {
              product: entry.product,
              quantity: entry.quantity as number,
              // Carts saved before sizes were asked for don't have these.
              size: typeof entry.size === 'string' ? entry.size : null,
              source: entry.source ?? null,
            },
          ]
        : [],
    );
  } catch {
    return [];
  }
}
