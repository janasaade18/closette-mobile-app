import type { DailyOutfitPiece, DailyPieceSlot } from '@/features/daily/types';

import { outfitAround, sizeOf, tidySize } from '../utils/zoom';

const piece = (id: string, slot: DailyPieceSlot): DailyOutfitPiece => ({
  id,
  slot,
  name: id,
  imageUrl: `https://x/${id}.webp`,
  source: 'closet',
});

describe('the size of a piece', () => {
  it('is read from the picture', () => {
    expect(sizeOf('https://x/a.webp?v=k1&z=1.25')).toBe(1.25);
    expect(sizeOf('https://x/a.webp?v=k1')).toBe(1);
    expect(sizeOf(null)).toBe(1);
  });

  it('is normal when the address makes no sense', () => {
    for (const z of ['0', '99', 'big', '1.2.3']) {
      expect(sizeOf(`https://x/a.webp?v=k1&z=${z}`)).toBe(1);
    }
  });

  it('moves in steps of 5% and stops at the ends', () => {
    expect(tidySize(1.234)).toBe(1.25);
    expect(tidySize(1.15 + 0.05)).toBe(1.2);
    expect(tidySize(0.1)).toBe(0.5);
    expect(tidySize(7)).toBe(2.5);
  });
});

describe('the outfit around it', () => {
  it('fills the empty places and never replaces the piece', () => {
    const dress = piece('dress', 'dress');
    const around = outfitAround(dress, [
      piece('top', 'top'),
      piece('dress-2', 'dress'),
      piece('shoes', 'shoes'),
      piece('shoes-2', 'shoes'),
      dress,
    ]);
    expect(around.map((item) => item.id)).toEqual(['dress', 'shoes']);
  });

  it('skips clothes without a picture', () => {
    const top = piece('top', 'top');
    expect(outfitAround(top, [{ ...piece('bottom', 'bottom'), imageUrl: null }])).toEqual([top]);
  });
});
