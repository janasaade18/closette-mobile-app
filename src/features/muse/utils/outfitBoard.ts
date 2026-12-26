import { catalogProductById } from '@/features/catalog/api';
import { garmentDisplayName } from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import {
  accessoryPlace,
  makePieceFromGarment,
  slotFromMuseRole,
  sortDailyPieces,
  type DailyOutfitPiece,
} from '@/features/daily/types';
import type { MuseMarketplaceItem, MuseOutfit } from '@/features/muse/services/museApi';

function shopPiece(item: MuseMarketplaceItem): DailyOutfitPiece | null {
  const product = catalogProductById(item.product_id);
  if (product && product.photoStatus !== 'approved') return null;
  const imageUrl = product?.imageUrl ?? item.image_url ?? null;
  if (!imageUrl) return null;
  const slot = slotFromMuseRole(item.role, item.category, item.subcategory);
  return {
    id: item.product_id,
    slot,
    name: product?.name ?? item.name ?? item.subcategory ?? 'Shop piece',
    imageUrl,
    source: 'shop',
    brandName: product?.brandName ?? item.brand ?? null,
    price: product?.price ?? item.price ?? null,
    museRole:
      item.role ?? (slot === 'accessory' ? accessoryPlace(item.subcategory) : undefined),
  };
}

/** Everything in a Muse outfit, closet and shop together, ready for the collage. */
export function outfitBoardPieces(
  outfit: MuseOutfit,
  garmentById: ReadonlyMap<string, ClosetGarment>,
): DailyOutfitPiece[] {
  const roleById = new Map(Object.entries(outfit.roles ?? {}).map(([role, id]) => [id, role]));
  const shopById = new Map((outfit.marketplace_items ?? []).map((item) => [item.product_id, item]));
  const pieces: DailyOutfitPiece[] = [];
  for (const id of new Set([...(outfit.items ?? []), ...shopById.keys()])) {
    const garment = garmentById.get(id);
    const item = shopById.get(id);
    const piece = garment
      ? makePieceFromGarment(garment, garmentDisplayName(garment), roleById.get(id))
      : item
        ? shopPiece({ ...item, role: item.role ?? roleById.get(id) })
        : null;
    if (piece) pieces.push(piece);
  }
  return sortDailyPieces(pieces);
}
