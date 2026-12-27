import type { DailyOutfitPiece } from '@/features/daily/types';
import { togglePiece } from '@/features/outfitBuilder/utils/builder';

export const MIN_SIZE = 0.5;
export const MAX_SIZE = 2.5;
export const SIZE_STEP = 0.05;

/** In steps of 5%, so "125%" is really 125%. */
export function tidySize(value: number): number {
  const held = Math.min(MAX_SIZE, Math.max(MIN_SIZE, value));
  return Math.round(held / SIZE_STEP) / Math.round(1 / SIZE_STEP);
}

/**
 * How large a piece shows on outfits. It is part of the picture's address
 * (`&z=1.25`), so every saved, planned and suggested outfit that shows the
 * picture has it, also the ones that only stored the address.
 */
export function sizeOf(url: string | null | undefined): number {
  const value = Number(/[?&]z=([\d.]+)/.exec(url ?? '')?.[1] ?? 1);
  return Number.isFinite(value) && value >= MIN_SIZE && value <= MAX_SIZE ? value : 1;
}

/**
 * The piece with a few others around it, to judge its size. Only fills empty
 * places: nothing takes the piece's own.
 */
export function outfitAround(piece: DailyOutfitPiece, others: readonly DailyOutfitPiece[]): DailyOutfitPiece[] {
  let outfit = [piece];
  for (const other of others) {
    if (outfit.length >= 5) break;
    if (!other.imageUrl || outfit.some((worn) => worn.id === other.id)) continue;
    const next = togglePiece(outfit, other);
    // A longer outfit means that nothing had to make room.
    if (next.length > outfit.length) outfit = next;
  }
  return outfit;
}
