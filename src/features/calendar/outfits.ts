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

export type ShownPiece = DailyOutfitPiece;

/**
 * Stored pieces with today's photos. Closet pieces without a photo are left out.
 * `closet` is null while the closet hasn't loaded: the saved photos are used.
 */
export function withClosetPhotos(
  pieces: readonly DailyOutfitPiece[],
  closet: ReadonlyMap<string, ClosetGarment> | null,
): ShownPiece[] {
  const shown: ShownPiece[] = [];
  for (const piece of pieces) {
    if (piece.source !== 'closet') {
      shown.push({ ...piece });
      continue;
    }
    if (!closet) {
      if (piece.imageUrl) shown.push({ ...piece });
      continue;
    }
    const garment = closet.get(piece.id);
    if (!garment) continue;
    const imageUrl = garment.cutout_url ?? piece.imageUrl;
    if (imageUrl) shown.push({ ...piece, imageUrl });
  }
  return shown;
}

/** Route params for See it on me, without shoes and accessories. */
export function tryOnParams(pieces: readonly DailyOutfitPiece[]): Record<string, string> {
  const params: Record<string, string> = {};
  const put = (slot: DailyPieceSlot) => {
    const piece = pieces.find((item) => item.slot === slot);
    if (piece) params[slot] = `${piece.source}:${piece.id}`;
  };
  put('dress');
  if (!params.dress) {
    put('top');
    put('bottom');
  }
  put('outer');
  return params;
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
