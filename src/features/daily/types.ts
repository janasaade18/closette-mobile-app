import type { ClosetGarment } from '@/features/closet/types';
import type { MuseOccasion, MuseWeather } from '@/features/muse/services/museApi';

import type { OccasionChipId } from './occasion';

export type DailyPieceSlot =
  | 'outer'
  | 'top'
  | 'bottom'
  | 'dress'
  | 'shoes'
  | 'accessory';

export const DAILY_SLOT_ORDER: readonly DailyPieceSlot[] = [
  'outer',
  'top',
  'dress',
  'bottom',
  'shoes',
  'accessory',
];

export const DAILY_SLOT_LABELS: Record<DailyPieceSlot, string> = {
  outer: 'Outer layer',
  top: 'Top',
  bottom: 'Bottom',
  dress: 'Dress',
  shoes: 'Shoes',
  accessory: 'Accessory',
};

export type DailyOutfitPiece = {
  id: string;
  slot: DailyPieceSlot;
  name: string;
  imageUrl: string | null;
  source: 'closet' | 'shop';
  brandName?: string | null;
  brandId?: string | null;
  price?: number | null;
  currency?: string | null;
  /** Original Muse role key if different from DailyPieceSlot. */
  museRole?: string;
  /** True when a planned shop piece is no longer approved/active in the shop. */
  shopUnavailable?: boolean;
};

export type DailyOutfitData = {
  dateKey: string;
  recommendationId: string;
  outfitId: string;
  pieces: DailyOutfitPiece[];
  reason: string;
  reasons: string[];
  score?: number | null;
  occasion: MuseOccasion;
  occasionChipId?: OccasionChipId;
  occasionRequested?: MuseOccasion;
  occasionUsed?: MuseOccasion;
  occasionFallback?: boolean;
  weather?: MuseWeather;
  worn?: boolean;
  saved?: boolean;
  planned?: boolean;
  planNote?: string | null;
  dismissedPlanKey?: string | null;
  isYesterdayFallback?: boolean;
};

export type DailyOutfitStatus =
  | 'loading'
  | 'ready'
  | 'too_few_pieces'
  | 'error';

export function slotFromMuseRole(
  role?: string | null,
  category?: string | null,
  subcategory?: string | null,
): DailyPieceSlot {
  const r = (role ?? '').trim().toLowerCase();
  const c = (category ?? '').trim().toLowerCase();
  const s = (subcategory ?? '').trim().toLowerCase();

  if (r === 'outerwear' || r === 'outer' || c === 'outerwear') return 'outer';
  if (
    r === 'one_piece' ||
    r === 'one-piece' ||
    r === 'dress' ||
    c === 'one-piece' ||
    c === 'dresses' ||
    s === 'dress' ||
    s === 'jumpsuit' ||
    s === 'romper'
  ) {
    return 'dress';
  }
  if (r === 'bottom' || r === 'bottoms' || c === 'bottoms') return 'bottom';
  if (
    r === 'footwear' ||
    r === 'shoes' ||
    c === 'footwear' ||
    c === 'shoes'
  ) {
    return 'shoes';
  }
  if (
    r === 'accessory' ||
    r === 'accessories' ||
    r === 'bag' ||
    c === 'accessories' ||
    c === 'bags'
  ) {
    return 'accessory';
  }
  return 'top';
}

export function sortDailyPieces(pieces: DailyOutfitPiece[]): DailyOutfitPiece[] {
  return [...pieces].sort(
    (a, b) => DAILY_SLOT_ORDER.indexOf(a.slot) - DAILY_SLOT_ORDER.indexOf(b.slot),
  );
}

export function makePieceFromGarment(
  garment: ClosetGarment,
  displayName: string,
  role?: string | null,
): DailyOutfitPiece {
  return {
    id: garment.id,
    slot: slotFromMuseRole(role, garment.category, garment.subcategory),
    name: displayName,
    imageUrl: garment.cutout_url ?? null,
    source: 'closet',
    museRole: role ?? undefined,
  };
}
