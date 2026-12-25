import type { ClosetGarment } from '@/features/closet/types';
import {
  DAILY_SLOT_ORDER,
  sortDailyPieces,
  type DailyOutfitPiece,
  type DailyPieceSlot,
} from '@/features/daily/types';

import { shortDay, type DayKey } from './dates';
import type { OutfitDay, OutfitDayStatus, WearStats } from './types';

export const MAX_OUTFIT_PIECES = 12;
export const MAX_NAME_LENGTH = 60;
export const MAX_NOTE_LENGTH = 300;

/** The same pieces in any order give the same key. */
export function piecesKey(pieces: readonly Pick<DailyOutfitPiece, 'id'>[]): string {
  return [...new Set(pieces.map((piece) => piece.id))].sort().join(',');
}

const text = (value: unknown) => (typeof value === 'string' && value ? value : null);

/** Stored pieces come back as untyped JSON; skip anything that isn't a piece. */
export function readPieces(value: unknown): DailyOutfitPiece[] {
  if (!Array.isArray(value)) return [];
  const pieces: DailyOutfitPiece[] = [];
  for (const item of value as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const raw = item as Record<string, unknown>;
    const id = text(raw.id);
    const slot = DAILY_SLOT_ORDER.find((entry) => entry === raw.slot);
    if (!id || !slot) continue;
    pieces.push({
      id,
      slot,
      name: text(raw.name) ?? 'Piece',
      imageUrl: text(raw.imageUrl),
      source: raw.source === 'shop' ? 'shop' : 'closet',
      brandName: text(raw.brandName),
      brandId: text(raw.brandId),
      price: typeof raw.price === 'number' ? raw.price : null,
      currency: text(raw.currency),
      ...(text(raw.museRole) ? { museRole: text(raw.museRole)! } : {}),
    });
  }
  return sortDailyPieces(pieces);
}

export type ShownPiece = DailyOutfitPiece & { missing: boolean };

/**
 * Stored pieces with today's photos. A garment deleted from the closet loses
 * its photo too, so it is marked missing and shown as an icon with its name.
 * `closet` is null while the closet hasn't loaded: nothing is marked missing.
 */
export function withClosetPhotos(
  pieces: readonly DailyOutfitPiece[],
  closet: ReadonlyMap<string, ClosetGarment> | null,
): ShownPiece[] {
  return pieces.map((piece) => {
    if (piece.source !== 'closet' || !closet) return { ...piece, missing: false };
    const garment = closet.get(piece.id);
    return garment
      ? { ...piece, imageUrl: garment.cutout_url ?? piece.imageUrl, missing: false }
      : { ...piece, imageUrl: null, missing: true };
  });
}

/**
 * Route params for See it on me, without missing pieces. Shoes and accessories
 * go in `extras`: they are shown next to the picture, not worn in it.
 */
export function tryOnParams(
  pieces: readonly (DailyOutfitPiece & { missing?: boolean })[],
): Record<string, string> {
  const params: Record<string, string> = {};
  const put = (slot: DailyPieceSlot) => {
    const piece = pieces.find((item) => item.slot === slot && !item.missing);
    if (piece) params[slot] = `${piece.source}:${piece.id}`;
  };
  put('dress');
  if (!params.dress) {
    put('top');
    put('bottom');
  }
  put('outer');
  const extras = pieces
    .filter((piece) => (piece.slot === 'shoes' || piece.slot === 'accessory') && !piece.missing)
    .map((piece) => `${piece.source}:${piece.id}`);
  if (extras.length && Object.keys(params).length) params.extras = extras.join(',');
  return params;
}

export function missingPiecesMessage(pieces: readonly ShownPiece[]): string | null {
  const names = pieces.filter((piece) => piece.missing).map((piece) => piece.name);
  if (!names.length) return null;
  return names.length === 1
    ? `${names[0]} is no longer in your closet.`
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are no longer in your closet.`;
}

/** "Red sweater & navy jeans" */
export function defaultOutfitName(pieces: readonly DailyOutfitPiece[]): string {
  const bySlot = (slot: DailyPieceSlot) => pieces.find((piece) => piece.slot === slot)?.name.trim();
  const names = bySlot('dress')
    ? [bySlot('dress'), bySlot('outer')]
    : [bySlot('top') ?? bySlot('outer'), bySlot('bottom')];
  const parts = names.filter((name): name is string => Boolean(name));
  if (!parts.length && pieces[0]?.name.trim()) parts.push(pieces[0].name.trim());
  if (!parts.length) return 'My outfit';
  const [first, second] = parts;
  const joined = second ? `${first} & ${second.charAt(0).toLowerCase()}${second.slice(1)}` : first!;
  return joined.length > MAX_NAME_LENGTH ? `${joined.slice(0, MAX_NAME_LENGTH - 1).trimEnd()}…` : joined;
}

/**
 * What a day becomes when an outfit is put on it. Past days are a record of
 * what was worn; today and later are plans, unless today was already worn.
 */
export function statusForDay(
  day: DayKey,
  today: DayKey,
  existing: Pick<OutfitDay, 'status'> | null,
): OutfitDayStatus {
  return day < today || (day === today && existing?.status === 'worn') ? 'worn' : 'planned';
}

/** "4 times · last on 18 Dec" */
export function wearLabel(stats: WearStats, today?: DayKey): string {
  if (stats.count === 0 || !stats.lastDay) return 'Not worn yet';
  const times = stats.count === 1 ? 'Once' : `${stats.count} times`;
  return `${times} · last on ${shortDay(stats.lastDay, today)}`;
}
