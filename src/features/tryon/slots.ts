import type { CatalogProduct } from '@/features/catalog/types';
import { garmentDisplayName } from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';

import type {
  TryOnExtra,
  TryOnExtraKind,
  TryOnOutfit,
  TryOnSelection,
  TryOnSlot,
} from './types';

/**
 * Keep in sync with the backend rules in closette/src/tryon/tryon-plan.ts.
 * The backend re-checks everything; these only shape the picker.
 */

export const SLOTS: readonly TryOnSlot[] = ['top', 'bottom', 'dress', 'outer'];

export const SLOT_TITLES: Record<TryOnSlot, string> = {
  top: 'Top',
  bottom: 'Bottom',
  dress: 'Dress',
  outer: 'Outer layer',
};

/** Words used in progress copy: "Adding your bottoms". */
export const SLOT_PROGRESS: Record<TryOnSlot, string> = {
  top: 'top',
  bottom: 'bottoms',
  dress: 'dress',
  outer: 'outer layer',
};

const CLOSET_GROUP_SLOTS: Record<string, TryOnSlot> = {
  tops: 'top',
  bottoms: 'bottom',
  'one-piece': 'dress',
  outerwear: 'outer',
};

const CLOSET_TYPE_SLOTS: Record<string, TryOnSlot> = {
  't-shirt': 'top',
  shirt: 'top',
  polo: 'top',
  blouse: 'top',
  sweater: 'top',
  hoodie: 'top',
  'tank-top': 'top',
  sweatshirt: 'top',
  jeans: 'bottom',
  trousers: 'bottom',
  chinos: 'bottom',
  shorts: 'bottom',
  skirt: 'bottom',
  leggings: 'bottom',
  dress: 'dress',
  jumpsuit: 'dress',
  romper: 'dress',
  jacket: 'outer',
  coat: 'outer',
  blazer: 'outer',
  'trench-coat': 'outer',
  raincoat: 'outer',
};

const PRODUCT_SLOTS: Record<string, TryOnSlot> = {
  tops: 'top',
  bottoms: 'bottom',
  dresses: 'dress',
  outerwear: 'outer',
};

const clean = (value: string | null | undefined) => (value ?? '').trim().toLowerCase();

export function slotForGarment(garment: ClosetGarment): TryOnSlot | null {
  return CLOSET_GROUP_SLOTS[clean(garment.category)] ?? CLOSET_TYPE_SLOTS[clean(garment.subcategory)] ?? null;
}

export function slotForProduct(product: Pick<CatalogProduct, 'category'>): TryOnSlot | null {
  return PRODUCT_SLOTS[clean(product.category)] ?? null;
}

/** True for shop categories See it on me can dress (tops, bottoms, dresses, outerwear). */
export function isTryOnCategory(category: string | null | undefined) {
  return Boolean(PRODUCT_SLOTS[clean(category)]);
}

export function selectionFromGarment(garment: ClosetGarment): TryOnSelection | null {
  const slot = slotForGarment(garment);
  if (!slot) return null;
  return {
    source: 'closet',
    id: garment.id,
    slot,
    name: garmentDisplayName(garment),
    imageUrl: garment.cutout_url,
  };
}

export function selectionFromProduct(product: CatalogProduct): TryOnSelection | null {
  const slot = slotForProduct(product);
  if (!slot || !product.imageUrl) return null;
  return {
    source: 'shop',
    id: product.id,
    slot,
    name: product.name,
    imageUrl: product.imageUrl,
    brandId: product.brandId,
    brandName: product.brandName,
    price: product.price,
  };
}

export const MAX_EXTRAS = 4;

const EXTRA_KINDS: Record<string, TryOnExtraKind> = {
  footwear: 'shoes',
  shoes: 'shoes',
  bags: 'bag',
  accessories: 'accessory',
};

/** Null for clothes: those go on the person. */
export function extraKind(
  category: string | null | undefined,
  subcategory?: string | null,
): TryOnExtraKind | null {
  const kind = EXTRA_KINDS[clean(category)] ?? null;
  return kind === 'accessory' && clean(subcategory) === 'bag' ? 'bag' : kind;
}

export function extraFromGarment(garment: ClosetGarment): TryOnExtra | null {
  const kind = extraKind(garment.category, garment.subcategory);
  if (!kind) return null;
  return {
    source: 'closet',
    id: garment.id,
    kind,
    name: garmentDisplayName(garment),
    imageUrl: garment.cutout_url,
  };
}

export function extraFromProduct(product: CatalogProduct): TryOnExtra | null {
  const kind = extraKind(product.category, product.subcategory);
  if (!kind || !product.imageUrl) return null;
  return {
    source: 'shop',
    id: product.id,
    kind,
    name: product.name,
    imageUrl: product.imageUrl,
    brandId: product.brandId,
    brandName: product.brandName,
    price: product.price,
  };
}

/** One pair of shoes and one bag; the rest of the space is for accessories. */
export function addExtra(extras: TryOnExtra[], extra: TryOnExtra): TryOnExtra[] {
  if (extras.some((item) => item.id === extra.id)) return extras;
  const kept =
    extra.kind === 'accessory' ? extras : extras.filter((item) => item.kind !== extra.kind);
  return kept.length < MAX_EXTRAS ? [...kept, extra] : extras;
}

/** Put a piece in its slot. A dress clears the top and bottom, and the reverse. */
export function placeInOutfit(outfit: TryOnOutfit, piece: TryOnSelection): TryOnOutfit {
  const next: TryOnOutfit = { ...outfit, [piece.slot]: piece };
  if (piece.slot === 'dress') {
    delete next.top;
    delete next.bottom;
  }
  if (piece.slot === 'top' || piece.slot === 'bottom') {
    delete next.dress;
  }
  return next;
}

export function removeFromOutfit(outfit: TryOnOutfit, slot: TryOnSlot): TryOnOutfit {
  const next = { ...outfit };
  delete next[slot];
  return next;
}

/** Why a slot can't be filled right now, if it can't. */
export function slotBlockedBy(outfit: TryOnOutfit, slot: TryOnSlot): string | null {
  if ((slot === 'top' || slot === 'bottom') && outfit.dress) {
    return 'The dress covers this';
  }
  if (slot === 'dress' && (outfit.top || outfit.bottom)) {
    return 'Replaces top and bottom';
  }
  return null;
}

export function outfitPieces(outfit: TryOnOutfit): TryOnSelection[] {
  return SLOTS.map((slot) => outfit[slot]).filter((piece): piece is TryOnSelection => Boolean(piece));
}

/** Route params use "closet:<id>" or "shop:<id>" per slot. */
export function encodePiece(piece: { source: string; id: string }) {
  return `${piece.source}:${piece.id}`;
}

export function decodePiece(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  const match = raw?.match(/^(closet|shop):([0-9a-f-]{36})$/i);
  return match ? { source: match[1] as 'closet' | 'shop', id: match[2] } : null;
}

/** Shoes and accessories come as one list: "closet:<id>,shop:<id>". */
export function decodePieces(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value.join(',') : (value ?? '');
  return raw
    .split(',')
    .map((part) => decodePiece(part.trim()))
    .filter((piece): piece is NonNullable<ReturnType<typeof decodePiece>> => Boolean(piece));
}
