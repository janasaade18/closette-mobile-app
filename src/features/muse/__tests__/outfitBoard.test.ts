/// <reference types="jest" />

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { rememberProducts } from '@/features/catalog/api';
import type { CatalogProduct } from '@/features/catalog/types';
import type { ClosetGarment } from '@/features/closet/types';
import { buildDailyOutfitFromMuse } from '@/features/daily/dailyStore';
import type { MuseOutfit } from '@/features/muse/services/museApi';

import { outfitBoardPieces, withShopPieces } from '../utils/outfitBoard';

const garment = (id: string, category: string, subcategory: string) =>
  ({ id, category, subcategory, cutout_url: `${id}.webp` }) as ClosetGarment;

const closet = new Map(
  [
    garment('shirt', 'tops', 'shirt'),
    garment('jeans', 'bottoms', 'jeans'),
    garment('boots', 'footwear', 'boots'),
  ].map((item) => [item.id, item]),
);

const outfit = (marketplace_items: MuseOutfit['marketplace_items']) =>
  ({
    items: ['shirt', 'jeans', 'boots', 'gone', ...(marketplace_items ?? []).map((item) => item.product_id)],
    roles: { top: 'shirt', bottom: 'jeans', footwear: 'boots' },
    marketplace_items,
  }) as unknown as MuseOutfit;

describe('the full outfit picture', () => {
  it('shows closet clothes with the bag and earrings from the shop', () => {
    const pieces = outfitBoardPieces(
      outfit([
        { product_id: 'hoops', role: 'jewelry', image_url: 'hoops.webp', name: 'Gold hoops' },
        { product_id: 'bag', role: 'bag', image_url: 'bag.webp' },
      ]),
      closet,
    );
    expect(pieces.map((piece) => [piece.id, piece.slot, piece.source, piece.museRole])).toEqual([
      ['shirt', 'top', 'closet', 'top'],
      ['jeans', 'bottom', 'closet', 'bottom'],
      ['boots', 'shoes', 'closet', 'footwear'],
      ['hoops', 'accessory', 'shop', 'jewelry'],
      ['bag', 'accessory', 'shop', 'bag'],
    ]);
  });

  it('leaves out shop pieces without an approved photo', () => {
    rememberProducts([{ id: 'hidden', photoStatus: 'rejected', imageUrl: 'x.webp' } as CatalogProduct]);
    const pieces = outfitBoardPieces(
      outfit([
        { product_id: 'hidden', role: 'bag', image_url: 'x.webp' },
        { product_id: 'nophoto', role: 'jewelry' },
      ]),
      closet,
    );
    expect(pieces.map((piece) => piece.id)).toEqual(['shirt', 'jeans', 'boots']);
  });

  it('keeps the shop pieces when a look is saved, at the price of today', () => {
    const day = 86_400_000;
    rememberProducts([
      {
        id: 'tote',
        name: 'Straw tote',
        brandId: 'b',
        photoStatus: 'approved',
        imageUrl: 'tote.webp',
        price: 100,
        salePrice: 70,
        saleStartsAt: new Date(Date.now() - day).toISOString(),
        saleEndsAt: new Date(Date.now() + day).toISOString(),
      } as CatalogProduct,
    ]);
    const look = outfit([{ product_id: 'tote', role: 'bag' }]);
    const built = buildDailyOutfitFromMuse({ outfit: look, recommendationId: 'r', wardrobeById: closet });
    expect(built.pieces.map((piece) => piece.id)).toEqual(['shirt', 'jeans', 'boots']);
    const { pieces } = withShopPieces(built, look);
    expect(pieces.map((piece) => piece.id)).toEqual(['shirt', 'jeans', 'boots', 'tote']);
    expect(pieces[3]).toMatchObject({ source: 'shop', slot: 'accessory', brandId: 'b', price: 70 });
  });
});
