import AsyncStorage from '@react-native-async-storage/async-storage';

import { localDateKey } from '@/features/calendar/dates';
import { piecesKey } from '@/features/calendar/outfits';
import {
  garmentColorName,
  garmentDisplayName,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import type {
  MuseOccasion,
  MuseOutfit,
  MuseWeather,
} from '@/features/muse/services/museApi';

import type { OccasionChipId } from './occasion';
import { clearShownOutfitsWithItem, recordShownOutfit } from './recentOutfits';
import {
  makePieceFromGarment,
  pieceAccessoryPlace,
  sortDailyPieces,
  type DailyOutfitData,
  type DailyOutfitPiece,
  type DailyPieceSlot,
} from './types';

/** Added to the key of a turned-down outfit that was already worn today. */
const WORN_MARK = 'worn';

/**
 * What to remember when today's outfit is swapped for another, so reopening
 * Home doesn't bring the planned or worn one back.
 */
export function dismissedKeyFor(outfit: DailyOutfitData | null | undefined): string | null {
  if (!outfit) return null;
  if (outfit.worn) return `${outfit.wornPiecesKey ?? piecesKey(outfit.pieces)},${WORN_MARK}`;
  if (outfit.planned) return piecesKey(outfit.pieces);
  return outfit.dismissedPlanKey ?? null;
}

/** Was this day's outfit turned down since it was planned or worn? */
export function isDismissed(
  day: { status: string; pieces: readonly { id: string }[] } | null | undefined,
  dismissedKey: string | null | undefined,
): boolean {
  if (!day?.pieces.length || !dismissedKey) return false;
  const key = piecesKey(day.pieces);
  return dismissedKey === (day.status === 'worn' ? `${key},${WORN_MARK}` : key);
}

/** True when the outfit that was turned down is the one worn today. */
export function dismissedWorn(outfit: DailyOutfitData | null | undefined): boolean {
  return Boolean(outfit?.dismissedPlanKey?.endsWith(`,${WORN_MARK}`));
}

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

export { localDateKey };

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
      occasionChipId: parsed.occasionChipId,
      occasionRequested: parsed.occasionRequested,
      occasionUsed: parsed.occasionUsed,
      occasionFallback: Boolean(parsed.occasionFallback),
      weather: parsed.weather,
      worn: Boolean(parsed.worn),
      saved: Boolean(parsed.saved),
      planned: Boolean(parsed.planned),
      planNote: typeof parsed.planNote === 'string' ? parsed.planNote : null,
      dismissedPlanKey:
        typeof parsed.dismissedPlanKey === 'string' ? parsed.dismissedPlanKey : null,
      ...(typeof parsed.wornPiecesKey === 'string' ? { wornPiecesKey: parsed.wornPiecesKey } : {}),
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
    // Worn yesterday doesn't mean worn today.
    worn: false,
    isYesterdayFallback: true,
  };
}

export async function saveCachedDailyOutfit(
  userId: string,
  outfit: DailyOutfitData,
): Promise<void> {
  const deleted = deletedGarments.get(userId);
  // A request that started before a deletion must not bring the item back.
  if (deleted && outfit.pieces.some((piece) => piece.source !== 'shop' && deleted.has(piece.id))) {
    return;
  }
  const key = dailyStorageKey(userId, outfit.dateKey);
  await AsyncStorage.setItem(key, JSON.stringify(outfit));
  if (!outfit.isYesterdayFallback && outfit.pieces.length > 0) {
    void recordShownOutfit(
      userId,
      outfit.dateKey,
      outfit.pieces.map((piece) => piece.id),
    );
  }
  emitDailyOutfit(userId, outfit);
}

const deletedGarments = new Map<string, Set<string>>();
const garmentDeletionListeners = new Map<string, Set<(garmentId: string) => void>>();

export function subscribeDeletedGarments(
  userId: string,
  listener: (garmentId: string) => void,
): () => void {
  let set = garmentDeletionListeners.get(userId);
  if (!set) {
    set = new Set();
    garmentDeletionListeners.set(userId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) garmentDeletionListeners.delete(userId);
  };
}

export function containsClosetGarment(
  outfit: Pick<DailyOutfitData, 'pieces'> | null | undefined,
  garmentId: string,
): boolean {
  return Boolean(
    outfit?.pieces?.some((piece) => piece.id === garmentId && piece.source !== 'shop'),
  );
}

/** Clears today's and yesterday's outfits that use a deleted closet item. */
export async function clearDailyOutfitsWithItem(userId: string, garmentId: string): Promise<void> {
  const now = new Date();
  const days = [localDateKey(now), yesterdayDateKey(now)];
  let deleted = deletedGarments.get(userId);
  if (!deleted) {
    deleted = new Set();
    deletedGarments.set(userId, deleted);
  }
  deleted.add(garmentId);

  const results = await Promise.allSettled([
    ...days.map(async (day) => {
      const outfit = await loadCachedDailyOutfit(userId, day);
      if (containsClosetGarment(outfit, garmentId)) {
        await AsyncStorage.removeItem(dailyStorageKey(userId, day));
      }
    }),
    clearShownOutfitsWithItem(userId, garmentId, days),
  ]);

  for (const listener of garmentDeletionListeners.get(userId) ?? []) {
    listener(garmentId);
  }

  const failed = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
  if (failed) throw failed.reason;
}

/** Restored items can be saved in daily outfits again. */
const garmentRestoreListeners = new Map<string, Set<() => void>>();

export function subscribeRestoredGarments(userId: string, listener: () => void): () => void {
  let set = garmentRestoreListeners.get(userId);
  if (!set) {
    set = new Set();
    garmentRestoreListeners.set(userId, set);
  }
  set.add(listener);
  return () => {
    set?.delete(listener);
    if (set && set.size === 0) garmentRestoreListeners.delete(userId);
  };
}

export function allowRestoredGarments(userId: string, garmentIds: readonly string[]) {
  const deleted = deletedGarments.get(userId);
  if (deleted) {
    for (const id of garmentIds) deleted.delete(id);
  }
  for (const listener of garmentRestoreListeners.get(userId) ?? []) listener();
}

/** "Black trousers" */
export function cleanGarmentTitle(garment: ClosetGarment): string {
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
  occasionChipId?: OccasionChipId;
  occasionRequested?: MuseOccasion;
  occasionUsed?: MuseOccasion;
  occasionFallback?: boolean;
  weather?: MuseWeather;
  dateKey?: string;
}): DailyOutfitData {
  const roleById = new Map<string, string>();
  for (const [role, id] of Object.entries(input.outfit.roles ?? {})) {
    if (typeof id === 'string') {
      roleById.set(id, role);
    }
  }

  // Home daily outfits are strictly closet-only (never include shop pieces).
  const pieces: DailyOutfitPiece[] = [];
  for (const id of input.outfit.items ?? []) {
    const role = roleById.get(id);
    const garment = input.wardrobeById.get(id);
    if (garment) {
      pieces.push(makePieceFromGarment(garment, cleanGarmentTitle(garment), role));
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
    occasionChipId: input.occasionChipId,
    occasionRequested: input.occasionRequested,
    occasionUsed: input.occasionUsed,
    occasionFallback: Boolean(input.occasionFallback),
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

  const place = pieceAccessoryPlace({ ...nextPiece, slot });
  const inSlot = current.pieces.filter((piece) => piece.slot === slot);
  // An outfit can carry a bag, a necklace and a scarf. Change the right one.
  const target = place
    ? (inSlot.find((piece) => pieceAccessoryPlace(piece) === place) ??
      (inSlot.length === 1 ? inSlot[0] : undefined))
    : inSlot[0];

  let replaced = false;
  const updatedPieces = current.pieces.map((piece) => {
    if (piece === target) {
      replaced = true;
      return { ...nextPiece, slot };
    }
    return piece;
  });

  const nextDismissedPlanKey = dismissedKeyFor(current);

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
      wornPiecesKey: undefined,
      saved: false,
      planned: false,
      planNote: null,
      dismissedPlanKey: nextDismissedPlanKey,
    };
    await saveCachedDailyOutfit(userId, next);
    return next;
  }

  const next: DailyOutfitData = {
    ...current,
    pieces: sortDailyPieces(updatedPieces),
    worn: false,
    wornPiecesKey: undefined,
    saved: false,
    planned: false,
    planNote: null,
    dismissedPlanKey: nextDismissedPlanKey,
  };
  await saveCachedDailyOutfit(userId, next);
  return next;
}

export async function replaceOutfitInDailyCache(
  userId: string,
  nextOutfit: DailyOutfitData,
): Promise<DailyOutfitData> {
  const current = await loadCachedDailyOutfit(userId);
  const dismissedPlanKey =
    nextOutfit.dismissedPlanKey !== undefined
      ? nextOutfit.dismissedPlanKey
      : dismissedKeyFor(current);
  const normalized: DailyOutfitData = {
    ...nextOutfit,
    dateKey: localDateKey(),
    pieces: sortDailyPieces(nextOutfit.pieces),
    planned: Boolean(nextOutfit.planned),
    planNote: nextOutfit.planned ? (nextOutfit.planNote ?? null) : null,
    dismissedPlanKey,
    isYesterdayFallback: false,
  };
  await saveCachedDailyOutfit(userId, normalized);
  return normalized;
}
