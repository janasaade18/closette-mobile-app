/// <reference types="jest" />

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import type { CatalogProduct } from '@/features/catalog/types';
import type { ClosetGarment } from '@/features/closet/types';

import { addExtra, decodePieces, extraFromGarment, extraFromProduct, extraKind } from '../slots';
import type { TryOnExtra, TryOnExtraKind } from '../types';

const extra = (id: string, kind: TryOnExtraKind): TryOnExtra => ({
  source: 'closet',
  id,
  kind,
  name: id,
  imageUrl: null,
});
const ids = (extras: TryOnExtra[]) => extras.map((item) => item.id);

describe('shoes and accessories in See it on me', () => {
  it('knows what is not worn in the picture', () => {
    expect(extraKind('footwear', 'boots')).toBe('shoes');
    expect(extraKind('accessories', 'bag')).toBe('bag');
    expect(extraKind('Bags')).toBe('bag');
    expect(extraKind('accessories', 'earrings')).toBe('accessory');
    expect(extraKind('tops', 'shirt')).toBeNull();
  });

  it('reads closet pieces and shop products', () => {
    const garment = { id: 'g', category: 'accessories', subcategory: 'necklace', cutout_url: 'n.webp' };
    expect(extraFromGarment(garment as ClosetGarment)).toMatchObject({ source: 'closet', kind: 'accessory' });
    const product = { id: 'p', name: 'Tote', category: 'Bags', subcategory: null, imageUrl: 't.webp', price: 40 };
    expect(extraFromProduct(product as CatalogProduct)).toMatchObject({ source: 'shop', kind: 'bag', price: 40 });
    expect(extraFromProduct({ ...product, category: 'Tops' } as CatalogProduct)).toBeNull();
  });

  it('keeps one pair of shoes, one bag and four pieces at most', () => {
    let list = [extra('boots', 'shoes'), extra('tote', 'bag')];
    expect(ids(addExtra(list, extra('sneakers', 'shoes')))).toEqual(['tote', 'sneakers']);
    list = addExtra(addExtra(list, extra('necklace', 'accessory')), extra('earrings', 'accessory'));
    expect(ids(list)).toEqual(['boots', 'tote', 'necklace', 'earrings']);
    expect(addExtra(list, extra('belt', 'accessory'))).toBe(list);
    expect(addExtra(list, extra('necklace', 'accessory'))).toBe(list);
    expect(addExtra(list, extra('clutch', 'bag'))).toHaveLength(4);
  });

  it('reads the list in a link and skips what is not a piece', () => {
    const a = '00000000-0000-4000-8000-00000000000a';
    const b = '00000000-0000-4000-8000-00000000000b';
    expect(decodePieces(`closet:${a}, shop:${b},nope,`)).toEqual([
      { source: 'closet', id: a },
      { source: 'shop', id: b },
    ]);
    expect(decodePieces(undefined)).toEqual([]);
  });
});
