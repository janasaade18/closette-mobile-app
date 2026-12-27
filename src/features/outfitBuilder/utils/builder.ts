import { MAX_OUTFIT_PIECES } from '@/features/calendar/outfits';
import {
  pieceAccessoryPlace,
  sortDailyPieces,
  type DailyOutfitPiece,
  type DailyPieceSlot,
} from '@/features/daily/types';

/** One piece alone isn't an outfit. */
export const MIN_OUTFIT_PIECES = 2;

/** A dress takes the place of a top and a bottom, and the other way round. */
const TAKES_PLACE_OF: Partial<Record<DailyPieceSlot, DailyPieceSlot[]>> = {
  dress: ['top', 'bottom'],
  top: ['dress'],
  bottom: ['dress'],
};

/** One bag, one piece of jewelry and one other accessory can go together. */
function samePlace(a: DailyOutfitPiece, b: DailyOutfitPiece) {
  return a.slot === b.slot && pieceAccessoryPlace(a) === pieceAccessoryPlace(b);
}

/**
 * Tapping a piece puts it on, in place of what it can't be worn with. Tapping
 * it again takes it off.
 */
export function togglePiece(pieces: DailyOutfitPiece[], piece: DailyOutfitPiece): DailyOutfitPiece[] {
  if (pieces.some((worn) => worn.id === piece.id)) {
    return pieces.filter((worn) => worn.id !== piece.id);
  }
  const out = TAKES_PLACE_OF[piece.slot] ?? [];
  const kept = pieces.filter((worn) => !samePlace(worn, piece) && !out.includes(worn.slot));
  return sortDailyPieces([...kept, piece]).slice(0, MAX_OUTFIT_PIECES);
}
