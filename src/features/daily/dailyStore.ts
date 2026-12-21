import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  garmentColorName,
  garmentDisplayName,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import type {
  MuseMarketplaceItem,
  MuseOccasion,
  MuseOutfit,
  MuseWeather,
} from '@/features/muse/services/museApi';

import {
  slotFromMuseRole,
  sortDailyPieces,
  type DailyOutfitData,
  type DailyOutfitPiece,
  type DailyPieceSlot,
} from './types';

type DailyListener = (outfit: DailyOutfitData | null) => void;

const listenersByUser = new Map<string, Set<DailyListener>>();
let pendingUpdateNotice: string | null = null;

export function setDailyUpdateNotice(message: string) {
  pendingUpdateNotice = message;
}

export function consumeDailyUpdateNotice(): string | null {
  const value = pendingUpdateNotice;
  pendingUpdateNotice = null;
  return value;
}

export function localDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function yesterdayDateKey(date = new Date()): string {
  const copy = new Date(date);
  copy.setDate(copy.getDate() - 1);
  return localDateKey(copy);
}

export function dailyStorageKey(userId: string, dateKey = localDateKey()): string {
  return `daily:${userId}:${dateKey}`;
}

export function subscribeDailyOutfit(
  userId: string,
  listener: DailyListener,
): () => void {
  let set = listenersByUser.get(userId);
  if (!set) {
    set = new Set();
    listenersByUser.set(userId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) {
      listenersByUser.delete(userId);
    }
  };
}

export function emitDailyOutfit(userId: string, outfit: DailyOutfitData | null) {
  const set = listenersByUser.get(userId);
  if (!set) return;
  for (const listener of set) {
    listener(outfit);
  }
}

export async function loadCachedDailyOutfit(
  userId: string,
  dateKey = localDateKey(),
): Promise<DailyOutfitData | null> {
  try {
    const raw = await AsyncStorage.getItem(dailyStorageKey(userId, dateKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyOutfitData>;
    if (!parsed || !Array.isArray(parsed.pieces) || parsed.pieces.length === 0) {
      return null;
    }
    return {
      dateKey: parsed.dateKey ?? dateKey,
      recommendationId: parsed.recommendationId ?? '',
      outfitId: parsed.outfitId ?? '',
      pieces: sortDailyPieces(parsed.pieces),
      reason: parsed.reason ?? '',
      reasons: Array.isArray(parsed.reasons) ? parsed.reasons : [],
      score: typeof parsed.score === 'number' ? parsed.score : null,
      occasion: parsed.occasion ?? 'casual',
      weather: parsed.weather,
      worn: Boolean(parsed.worn),
      saved: Boolean(parsed.saved),
    };
  } catch {
    return null;
  }
}

export async function loadYesterdayDailyOutfit(
  userId: string,
): Promise<DailyOutfitData | null> {
  const yesterday = await loadCachedDailyOutfit(userId, yesterdayDateKey());
  if (!yesterday) return null;
  return {
    ...yesterday,
    isYesterdayFallback: true,
  };
}

export async function saveCachedDailyOutfit(
  userId: string,
  outfit: DailyOutfitData,
): Promise<void> {
  const key = dailyStorageKey(userId, outfit.dateKey);
  await AsyncStorage.setItem(key, JSON.stringify(outfit));
  emitDailyOutfit(userId, outfit);
}

function cleanGarmentTitle(garment: ClosetGarment): string {
  const color = garmentColorName(garment);
  const name = garmentDisplayName(garment);
  if (!color || name.toLowerCase().includes(color.toLowerCase())) {
    return name;
  }
  return `${color} ${name.toLowerCase()}`;
}

export function buildDailyOutfitFromMuse(input: {
  outfit: MuseOutfit;
  recommendationId: string;
  wardrobeById: Map<string, ClosetGarment>;
  occasion?: MuseOccasion;
  weather?: MuseWeather;
  dateKey?: string;
}): DailyOutfitData {
  const marketById = new Map<string, MuseMarketplaceItem>();
  for (const item of input.outfit.marketplace_items ?? []) {
    marketById.set(item.product_id, item);
  }

  const roleById = new Map<string, string>();
  for (const [role, id] of Object.entries(input.outfit.roles ?? {})) {
    if (typeof id === 'string') {
      roleById.set(id, role);
    }
  }

  const pieces: DailyOutfitPiece[] = [];
  for (const id of input.outfit.items ?? []) {
    const role = roleById.get(id);
    const garment = input.wardrobeById.get(id);
    if (garment) {
      pieces.push({
        id: garment.id,
        slot: slotFromMuseRole(role, garment.category, garment.subcategory),
        name: cleanGarmentTitle(garment),
        imageUrl: garment.cutout_url ?? null,
        source: 'closet',
        museRole: role,
      });
      continue;
    }

    const market = marketById.get(id);
    if (market) {
      pieces.push({
        id: market.product_id,
        slot: slotFromMuseRole(
          role ?? market.role,
          market.category,
          market.subcategory,
        ),
        name: market.name?.trim() || market.subcategory || market.category || 'Shop piece',
        imageUrl: market.image_url ?? null,
        source: 'shop',
        brandName: market.brand ?? 'Closette Shop',
        price: typeof market.price === 'number' ? market.price : null,
        currency: market.currency ?? 'USD',
        museRole: role ?? market.role,
      });
    }
  }

  const reasons = (input.outfit.reasons ?? [])
    .map((line) => line.trim())
    .filter(Boolean);
  const primaryReason =
    reasons[0] ||
    (typeof input.weather?.temperature_c === 'number'
      ? `Styled for ${input.weather.temperature_c}° today.`
      : 'Styled from your closet for today.');

  return {
    dateKey: input.dateKey ?? localDateKey(),
    recommendationId: input.recommendationId,
    outfitId: input.outfit.outfit_id,
    pieces: sortDailyPieces(pieces),
    reason: primaryReason,
    reasons,
    score: typeof input.outfit.score === 'number' ? input.outfit.score : null,
    occasion: input.occasion ?? 'casual',
    weather: input.weather,
    worn: false,
    saved: false,
  };
}

export async function replacePieceInDailyCache(
  userId: string,
  slot: DailyPieceSlot,
  nextPiece: DailyOutfitPiece,
): Promise<DailyOutfitData | null> {
  const current = await loadCachedDailyOutfit(userId);
  if (!current) return null;

  let replaced = false;
  const updatedPieces = current.pieces.map((piece) => {
    if (!replaced && piece.slot === slot) {
      replaced = true;
      return { ...nextPiece, slot };
    }
    return piece;
  });

  if (!replaced) {
    // If swapping into a dress, clear top and bottom; if swapping top/bottom, clear dress.
    const filtered = updatedPieces.filter((piece) => {
      if (slot === 'dress') return piece.slot !== 'top' && piece.slot !== 'bottom';
      if (slot === 'top' || slot === 'bottom') return piece.slot !== 'dress';
      return true;
    });
    filtered.push({ ...nextPiece, slot });
    const next: DailyOutfitData = {
      ...current,
      pieces: sortDailyPieces(filtered),
      worn: false,
    };
    await saveCachedDailyOutfit(userId, next);
    return next;
  }

  const next: DailyOutfitData = {
    ...current,
    pieces: sortDailyPieces(updatedPieces),
    worn: false,
  };
  await saveCachedDailyOutfit(userId, next);
  return next;
}

export async function replaceOutfitInDailyCache(
  userId: string,
  nextOutfit: DailyOutfitData,
): Promise<DailyOutfitData> {
  const normalized: DailyOutfitData = {
    ...nextOutfit,
    dateKey: localDateKey(),
    pieces: sortDailyPieces(nextOutfit.pieces),
    isYesterdayFallback: false,
  };
  await saveCachedDailyOutfit(userId, normalized);
  return normalized;
}
