import type { CatalogProduct } from '@/features/catalog/types';

import { addLine, cartLineKey, cartTotalCents, needsSize, readCart, withoutBought, type CartItem } from '../cart';

const product = (id: string, price: number, sizes: string[] = []) =>
  ({ id, name: id, price, salePrice: null, saleStartsAt: null, saleEndsAt: null, sizes }) as unknown as CatalogProduct;

const line = (item: CatalogProduct, size: string | null, quantity = 1): CartItem => ({
  product: item,
  size,
  quantity,
  source: 'shop',
});

const shirt = product('shirt', 50, ['S', 'M']);
const hat = product('hat', 19.99);

describe('cart', () => {
  it('keeps two sizes of the same product apart', () => {
    const items = [line(shirt, 'S'), line(shirt, 'M'), line(shirt, 'S')].reduce<CartItem[]>(addLine, []);
    expect(items.map((item) => [item.size, item.quantity])).toEqual([
      ['S', 2],
      ['M', 1],
    ]);
  });

  it('asks for a size only when the product has sizes', () => {
    expect(needsSize(line(shirt, null))).toBe(true);
    expect(needsSize(line(shirt, 'XL'))).toBe(true);
    expect(needsSize(line(shirt, 'M'))).toBe(false);
    expect(needsSize(line(hat, null))).toBe(false);
  });

  it('adds up in cents', () => {
    expect(cartTotalCents([line(shirt, 'S', 2), line(hat, null, 3)])).toBe(10000 + 5997);
  });

  it('takes out what was paid for and keeps what was added since', () => {
    const items = [line(shirt, 'S', 3), line(hat, null)];
    const left = withoutBought(items, [{ key: cartLineKey(line(shirt, 'S')), quantity: 2 }]);
    expect(left.map((item) => [item.product.id, item.quantity])).toEqual([
      ['shirt', 1],
      ['hat', 1],
    ]);
  });

  it('reads back what was saved, also from before sizes', () => {
    const saved = [line(shirt, 'S', 2)];
    expect(readCart(JSON.stringify(saved))).toEqual(saved);
    expect(readCart('[{"product":{"id":"old"},"quantity":2}]')).toEqual([
      { product: { id: 'old' }, quantity: 2, size: null, source: null },
    ]);
  });

  it('starts empty instead of crashing on something unreadable', () => {
    expect(readCart(null)).toEqual([]);
    expect(readCart('{oops')).toEqual([]);
    expect(readCart('{"a":1}')).toEqual([]);
    expect(readCart('[null,{"quantity":1},{"product":{"id":"x"},"quantity":0}]')).toEqual([]);
  });
});
