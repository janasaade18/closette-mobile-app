/// <reference types="jest" />

const mockStorage = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (key: string) => mockStorage.get(key) ?? null,
    setItem: async (key: string, value: string) => {
      mockStorage.set(key, value);
    },
    removeItem: async (key: string) => {
      mockStorage.delete(key);
    },
  },
}));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import type { ClosetGarment } from '@/features/closet/types';

import { replaceOutfitInDailyCache, replacePieceInDailyCache } from '../dailyStore';
import {
  makePieceFromGarment,
  pieceAccessoryPlace,
  pieceSlotLabel,
  slotFromMuseRole,
  type DailyOutfitData,
} from '../types';

const garment = (category: string, subcategory: string) =>
  ({ id: subcategory, category, subcategory, cutout_url: null }) as ClosetGarment;

describe('accessories in the daily look', () => {
  it('puts every accessory role in the accessory slot, never on top', () => {
    for (const role of ['bag', 'jewelry', 'accessory']) {
      expect(slotFromMuseRole(role)).toBe('accessory');
    }
    expect(slotFromMuseRole(undefined, 'Jewelry')).toBe('accessory');
  });

  it('still tells a bag, jewelry and the rest apart', () => {
    const place = (piece: ReturnType<typeof makePieceFromGarment>) => pieceAccessoryPlace(piece);
    expect(place(makePieceFromGarment(garment('accessories', 'bag'), 'Tote', 'bag'))).toBe('bag');
    expect(place(makePieceFromGarment(garment('accessories', 'earrings'), 'Hoops'))).toBe('jewelry');
    expect(place(makePieceFromGarment(garment('accessories', 'belt'), 'Belt'))).toBe('accessory');
    expect(place(makePieceFromGarment(garment('tops', 'shirt'), 'Shirt'))).toBeNull();
    expect(pieceSlotLabel({ slot: 'accessory', museRole: 'jewelry' })).toBe('Jewelry');
    expect(pieceSlotLabel({ slot: 'accessory' })).toBe('Accessory');
    expect(pieceSlotLabel({ slot: 'shoes' })).toBe('Shoes');
  });

  it('swaps the necklace and leaves the bag and the belt', async () => {
    const wear = (subcategory: string) =>
      makePieceFromGarment(garment('accessories', subcategory), subcategory);
    const outfit = (pieces: DailyOutfitData['pieces']): DailyOutfitData => ({
      dateKey: '',
      recommendationId: 'r',
      outfitId: 'o',
      pieces,
      reason: '',
      reasons: [],
      occasion: 'casual',
    });
    const names = (data: DailyOutfitData | null) => data?.pieces.map((piece) => piece.name);

    await replaceOutfitInDailyCache('me', outfit([wear('bag'), wear('necklace'), wear('belt')]));
    expect(names(await replacePieceInDailyCache('me', 'accessory', wear('earrings')))).toEqual([
      'bag',
      'earrings',
      'belt',
    ]);

    // Outfits saved before had one accessory, without saying which kind.
    await replaceOutfitInDailyCache('me', outfit([{ ...wear('bag'), museRole: 'accessory' }]));
    expect(names(await replacePieceInDailyCache('me', 'accessory', wear('necklace')))).toEqual(['necklace']);
  });
});
