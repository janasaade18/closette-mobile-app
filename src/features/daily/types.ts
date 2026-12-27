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

/** The three accessory spots Muse fills. All of them use the "accessory" slot. */
export type AccessoryPlace = 'bag' | 'jewelry' | 'accessory';

const PLACE_LABELS: Record<AccessoryPlace, string> = {
  bag: 'Bag',
  jewelry: 'Jewelry',
  accessory: 'Accessory',
};

export function accessoryPlace(value?: string | null): AccessoryPlace {
  const name = (value ?? '').trim().toLowerCase();
  if (name === 'bag' || name === 'bags') return 'bag';
  if (name === 'jewelry' || name === 'necklace' || name === 'earrings') return 'jewelry';
  return 'accessory';
}

/** Null for clothes and shoes. */
export function pieceAccessoryPlace(
  piece: Pick<DailyOutfitPiece, 'slot' | 'museRole'>,
): AccessoryPlace | null {
  return piece.slot === 'accessory' ? accessoryPlace(piece.museRole) : null;
}

export function pieceSlotLabel(piece: Pick<DailyOutfitPiece, 'slot' | 'museRole'>): string {
  const place = pieceAccessoryPlace(piece);
  return place ? PLACE_LABELS[place] : DAILY_SLOT_LABELS[piece.slot];
}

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
  /** Only while its size is being chosen. Otherwise the picture's address has it. */
  size?: number;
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
  /** Original key of a worn outfit whose trashed pieces are hidden. */
  wornPiecesKey?: string;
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
    r === 'jewelry' ||
    c === 'accessories' ||
    c === 'bags' ||
    c === 'jewelry'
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
  const slot = slotFromMuseRole(role, garment.category, garment.subcategory);
  return {
    id: garment.id,
    slot,
    name: displayName,
    imageUrl: garment.cutout_url ?? null,
    source: 'closet',
    museRole: role ?? (slot === 'accessory' ? accessoryPlace(garment.subcategory) : undefined),
  };
}
