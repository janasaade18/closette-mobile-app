/// <reference types="jest" />

import type { ClosetGarment } from '@/features/closet/types';
import type { DailyOutfitPiece } from '@/features/daily/types';

import {
  daysBetween,
  isDayKey,
  localDateKey,
  monthRange,
  monthWeeks,
  shiftMonth,
  shortDay,
} from '../dates';
import {
  defaultOutfitName,
  missingPiecesMessage,
  piecesKey,
  readPieces,
  statusForDay,
  tryOnParams,
  wearLabel,
  withClosetPhotos,
} from '../outfits';

const piece = (
  id: string,
  slot: DailyOutfitPiece['slot'],
  name: string,
  more: Partial<DailyOutfitPiece> = {},
): DailyOutfitPiece => ({ id, slot, name, imageUrl: `https://x/${id}.webp`, source: 'closet', ...more });

describe('dates', () => {
  it('uses the phone day, also just after midnight', () => {
    expect(localDateKey(new Date(2026, 11, 23, 0, 30))).toBe('2026-12-23');
  });

  it('builds Monday-first weeks', () => {
    const weeks = monthWeeks({ year: 2026, month: 12 });
    expect(weeks[0]).toEqual([
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks.flat().filter(Boolean).length).toBe(31);
  });

  it('handles month edges and leap years', () => {
    expect(monthRange({ year: 2028, month: 2 })).toEqual({ first: '2028-02-01', last: '2028-02-29' });
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth({ year: 2027, month: 1 }, -1)).toEqual({ year: 2026, month: 12 });
    expect(isDayKey('2026-02-30')).toBe(false);
  });

  it('counts days across the clock change', () => {
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });

  it('shows the year only for other years', () => {
    expect(shortDay('2026-12-18', '2026-12-22')).toBe('18 Dec');
    expect(shortDay('2025-12-18', '2026-12-22')).toBe('18 Dec 2025');
  });
});

describe('outfits', () => {
  const top = piece('b', 'top', 'Red sweater');
  const jeans = piece('a', 'bottom', 'Navy jeans');

  it('gives the same key in any order', () => {
    expect(piecesKey([top, jeans])).toBe(piecesKey([jeans, top]));
  });

  it('skips stored values that are not pieces', () => {
    const read = readPieces([jeans, null, { id: 'x' }, { id: 'y', slot: 'hat' }, top]);
    expect(read.map((item) => item.id)).toEqual(['b', 'a']);
    expect(readPieces('nope')).toEqual([]);
  });

  it('marks deleted garments, but only once the closet has loaded', () => {
    const closet = new Map([['a', { id: 'a', cutout_url: 'new.webp' } as ClosetGarment]]);
    const shown = withClosetPhotos([top, jeans, piece('s', 'shoes', 'Boots', { source: 'shop' })], closet);
    expect(shown.map((item) => [item.missing, item.imageUrl])).toEqual([
      [true, null],
      [false, 'new.webp'],
      [false, 'https://x/s.webp'],
    ]);
    expect(missingPiecesMessage(shown)).toBe('Red sweater is no longer in your closet.');
    expect(withClosetPhotos([top], null)[0]!.missing).toBe(false);
  });

  it('sends clothes to See it on me, with shoes and accessories on the side', () => {
    const boots = piece('s', 'shoes', 'Boots');
    const bag = piece('h', 'accessory', 'Tote', { source: 'shop' });
    expect(tryOnParams([top, { ...jeans, missing: true }, boots, bag])).toEqual({
      top: 'closet:b',
      extras: 'closet:s,shop:h',
    });
    expect(tryOnParams([boots, bag])).toEqual({});
    expect(tryOnParams([top, piece('d', 'dress', 'Dress')])).toEqual({ dress: 'closet:d' });
  });

  it('names outfits after their main pieces', () => {
    expect(defaultOutfitName([top, jeans])).toBe('Red sweater & navy jeans');
    expect(defaultOutfitName([piece('d', 'dress', 'Black dress')])).toBe('Black dress');
    expect(defaultOutfitName([piece('t', 'top', 'x'.repeat(80))]).length).toBe(60);
  });

  it('logs past days as worn and plans the rest', () => {
    expect(statusForDay('2026-12-21', '2026-12-22', null)).toBe('worn');
    expect(statusForDay('2026-12-22', '2026-12-22', null)).toBe('planned');
    expect(statusForDay('2026-12-22', '2026-12-22', { status: 'worn' })).toBe('worn');
    expect(statusForDay('2026-12-25', '2026-12-22', null)).toBe('planned');
  });

  it('describes wear history', () => {
    expect(wearLabel({ count: 0, lastDay: null })).toBe('Not worn yet');
    expect(wearLabel({ count: 1, lastDay: '2026-12-18' }, '2026-12-22')).toBe('Once · last on 18 Dec');
    expect(wearLabel({ count: 4, lastDay: '2026-12-18' }, '2026-12-22')).toBe(
      '4 times · last on 18 Dec',
    );
  });
});
