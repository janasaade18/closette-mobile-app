import type { DailyOutfitPiece, DailyPieceSlot } from '@/features/daily/types';

import { togglePiece } from '../utils/builder';

const piece = (id: string, slot: DailyPieceSlot, museRole?: string): DailyOutfitPiece => ({
  id,
  slot,
  name: id,
  imageUrl: null,
  source: 'closet',
  museRole,
});
const wear = (...pieces: DailyOutfitPiece[]) => pieces.reduce(togglePiece, [] as DailyOutfitPiece[]);
const ids = (pieces: DailyOutfitPiece[]) => pieces.map((item) => item.id);

const top = piece('top', 'top');
const bottom = piece('bottom', 'bottom');
const dress = piece('dress', 'dress');
const shoes = piece('shoes', 'shoes');

describe('forming an outfit', () => {
  it('puts a piece on, and off again', () => {
    expect(ids(wear(top, shoes))).toEqual(['top', 'shoes']);
    expect(ids(wear(top, shoes, top))).toEqual(['shoes']);
  });

  it('swaps a piece for another of the same kind', () => {
    expect(ids(wear(top, bottom, piece('top-2', 'top')))).toEqual(['top-2', 'bottom']);
  });

  it('wears a dress instead of a top and a bottom', () => {
    expect(ids(wear(top, bottom, shoes, dress))).toEqual(['dress', 'shoes']);
    expect(ids(wear(dress, shoes, bottom))).toEqual(['bottom', 'shoes']);
  });

  it('takes a jacket over anything', () => {
    expect(ids(wear(dress, piece('coat', 'outer')))).toEqual(['coat', 'dress']);
  });

  it('allows one bag, one piece of jewelry and one other accessory', () => {
    const bag = piece('bag', 'accessory', 'bag');
    const necklace = piece('necklace', 'accessory', 'jewelry');
    const scarf = piece('scarf', 'accessory', 'accessory');
    expect(ids(wear(top, bag, necklace, scarf))).toEqual(['top', 'bag', 'necklace', 'scarf']);
    expect(ids(wear(top, bag, piece('tote', 'accessory', 'bag')))).toEqual(['top', 'tote']);
  });
});
