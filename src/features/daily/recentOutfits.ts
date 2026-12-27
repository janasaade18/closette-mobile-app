import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  daysBetween,
  dayToDate,
  localDateKey,
  type DayKey,
} from '@/features/calendar/dates';
import { fetchDaysInRange } from '@/features/calendar/services/outfitsApi';
import type { OutfitDay } from '@/features/calendar/types';
import type { MuseRecentOutfit } from '@/features/muse/services/museApi';

import type { DailyOutfitPiece, DailyPieceSlot } from './types';

const HISTORY_WINDOW_DAYS = 7;
const SHOW_WHY_WINDOW_DAYS = 3;
const SHOW_WHY_SLOTS: ReadonlySet<DailyPieceSlot> = new Set(['top', 'dress', 'bottom']);

export function shownHistoryStorageKey(userId: string): string {
  return `daily:shown:${userId}`;
}

export function shiftDayKey(day: DayKey, deltaDays: number): DayKey {
  const date = dayToDate(day);
  date.setDate(date.getDate() + deltaDays);
  return localDateKey(date);
}

export async function loadShownOutfits(
  userId: string,
): Promise<Record<DayKey, string[]>> {
  try {
    const raw = await AsyncStorage.getItem(shownHistoryStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<DayKey, string[]> = {};
    for (const [day, items] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(items)) {
        const cleaned = items.filter((id): id is string => typeof id === 'string' && id.length > 0);
        if (cleaned.length > 0) result[day] = cleaned;
      }
    }
    return result;
  } catch {
    return {};
  }
}

let historyWrites: Promise<void> = Promise.resolve();

function queueHistoryWrite(write: () => Promise<void>): Promise<void> {
  const next = historyWrites.then(write, write);
  historyWrites = next.catch(() => undefined);
  return next;
}

export async function recordShownOutfit(
  userId: string,
  dateKey: DayKey,
  items: readonly string[],
  now: Date = new Date(),
): Promise<void> {
  const unique = Array.from(new Set(items.filter(Boolean)));
  if (unique.length === 0) return;
  await queueHistoryWrite(async () => {
    try {
      const existing = await loadShownOutfits(userId);
      const todayKey = localDateKey(now);
      const pruned: Record<DayKey, string[]> = {};
      for (const [day, ids] of Object.entries(existing)) {
        const age = daysBetween(day, todayKey);
        if (age >= 0 && age <= HISTORY_WINDOW_DAYS) {
          pruned[day] = ids;
        }
      }
      pruned[dateKey] = unique;
      await AsyncStorage.setItem(shownHistoryStorageKey(userId), JSON.stringify(pruned));
    } catch {
      // History storage must never block or throw.
    }
  });
}

/** Removes the shown outfits of the given days when they contain a deleted item. */
export async function clearShownOutfitsWithItem(
  userId: string,
  garmentId: string,
  days: readonly DayKey[],
): Promise<void> {
  await queueHistoryWrite(async () => {
    const existing = await loadShownOutfits(userId);
    let changed = false;
    for (const day of days) {
      if (existing[day]?.includes(garmentId)) {
        delete existing[day];
        changed = true;
      }
    }
    if (changed) {
      await AsyncStorage.setItem(shownHistoryStorageKey(userId), JSON.stringify(existing));
    }
  });
}

/**
 * Pure merge for the 7 days strictly before `targetKey`.
 * For each day: WORN calendar outfit (worn: true) beats shown-on-Home (worn: false).
 */
export function mergeRecentOutfits(
  targetKey: DayKey,
  calendarDays: readonly OutfitDay[],
  shownByDay: Record<DayKey, string[]>,
): MuseRecentOutfit[] {
  const wornByDay = new Map<DayKey, string[]>();
  for (const day of calendarDays) {
    if (day.status !== 'worn') continue;
    const ids = day.pieces.map((piece) => piece.id).filter(Boolean);
    if (ids.length > 0) {
      wornByDay.set(day.day, ids);
    }
  }

  const recent: MuseRecentOutfit[] = [];
  for (let offset = 1; offset <= HISTORY_WINDOW_DAYS; offset += 1) {
    const dayKey = shiftDayKey(targetKey, -offset);
    const daysAgo = daysBetween(dayKey, targetKey);
    if (daysAgo < 1 || daysAgo > HISTORY_WINDOW_DAYS) continue;

    const wornItems = wornByDay.get(dayKey);
    if (wornItems?.length) {
      recent.push({ days_ago: daysAgo, items: wornItems, worn: true });
      continue;
    }

    const shownItems = shownByDay[dayKey];
    if (shownItems?.length) {
      recent.push({ days_ago: daysAgo, items: shownItems, worn: false });
    }
  }

  return recent;
}

/**
 * Build recent_outfits for the 7 days before `targetDate` (not including it).
 * Never throws: if history cannot be loaded, returns an empty list.
 */
export async function buildRecentOutfits(input: {
  userId: string;
  targetDate?: Date | DayKey;
  fetchRange?: (userId: string, first: DayKey, last: DayKey) => Promise<OutfitDay[]>;
}): Promise<MuseRecentOutfit[]> {
  try {
    const targetKey =
      typeof input.targetDate === 'string'
        ? input.targetDate
        : localDateKey(input.targetDate ?? new Date());
    const first = shiftDayKey(targetKey, -HISTORY_WINDOW_DAYS);
    const last = shiftDayKey(targetKey, -1);
    const rangeLoader = input.fetchRange ?? fetchDaysInRange;

    const [calendarDays, shownByDay] = await Promise.all([
      rangeLoader(input.userId, first, last).catch(() => [] as OutfitDay[]),
      loadShownOutfits(input.userId).catch(() => ({} as Record<DayKey, string[]>)),
    ]);

    return mergeRecentOutfits(targetKey, calendarDays, shownByDay);
  } catch {
    return [];
  }
}

/**
 * Map garment ID -> smallest days_ago (1..3) from WORN calendar outfits only.
 */
export function buildRecentWornMap(
  targetDate: Date | DayKey,
  calendarDays: readonly OutfitDay[],
): Map<string, number> {
  const targetKey = typeof targetDate === 'string' ? targetDate : localDateKey(targetDate);
  const map = new Map<string, number>();

  for (const day of calendarDays) {
    if (day.status !== 'worn') continue;
    const daysAgo = daysBetween(day.day, targetKey);
    if (daysAgo < 1 || daysAgo > SHOW_WHY_WINDOW_DAYS) continue;
    for (const piece of day.pieces) {
      if (piece.source !== 'closet') continue;
      if (!SHOW_WHY_SLOTS.has(piece.slot)) continue;
      const prev = map.get(piece.id);
      if (prev == null || daysAgo < prev) {
        map.set(piece.id, daysAgo);
      }
    }
  }

  return map;
}

export async function loadRecentWornMap(
  userId: string,
  targetDate: Date | DayKey = new Date(),
  fetchRange: (userId: string, first: DayKey, last: DayKey) => Promise<OutfitDay[]> = fetchDaysInRange,
): Promise<Map<string, number>> {
  try {
    const targetKey = typeof targetDate === 'string' ? targetDate : localDateKey(targetDate);
    const first = shiftDayKey(targetKey, -SHOW_WHY_WINDOW_DAYS);
    const last = shiftDayKey(targetKey, -1);
    const days = await fetchRange(userId, first, last);
    return buildRecentWornMap(targetKey, days);
  } catch {
    return new Map();
  }
}

/**
 * "Worn yesterday" / "Worn 2 days ago" / "Worn 3 days ago" for worn tops,
 * dresses, and bottoms only. Returns null for shoes, outerwear, accessories.
 */
export function wornRecentlyLabel(
  piece: Pick<DailyOutfitPiece, 'id' | 'slot'>,
  wornDaysAgoById: ReadonlyMap<string, number>,
): string | null {
  if (!SHOW_WHY_SLOTS.has(piece.slot)) return null;
  const daysAgo = wornDaysAgoById.get(piece.id);
  if (daysAgo === 1) return 'Worn yesterday';
  if (daysAgo === 2) return 'Worn 2 days ago';
  if (daysAgo === 3) return 'Worn 3 days ago';
  return null;
}
