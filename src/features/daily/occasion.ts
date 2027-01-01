import AsyncStorage from '@react-native-async-storage/async-storage';

import { localDateKey } from '@/features/calendar/dates';
import type { ClosetGarment } from '@/features/closet/types';
import {
  recommendOutfits,
  type MuseOccasion,
  type MuseOutfit,
  type MuseRecentOutfit,
  type MuseWeather,
} from '@/features/muse/services/museApi';

import { buildDailyOutfitFromMuse, saveCachedDailyOutfit } from './dailyStore';
import { whyNoOutfit, type NoOutfit } from './noOutfit';
import { buildRecentOutfits } from './recentOutfits';
import type { DailyOutfitData } from './types';

export type OccasionChipId =
  | 'everyday'
  | 'work'
  | 'uni'
  | 'going-out'
  | 'gym'
  | 'events'
  | 'travel';

export type OccasionChip = {
  id: OccasionChipId;
  label: string;
  occasion: MuseOccasion;
};

export const OCCASION_CHIPS: readonly OccasionChip[] = [
  { id: 'everyday', label: 'Everyday', occasion: 'casual' },
  { id: 'work', label: 'Work', occasion: 'work' },
  { id: 'uni', label: 'Uni', occasion: 'smart-casual' },
  { id: 'going-out', label: 'Going out', occasion: 'smart-casual' },
  { id: 'gym', label: 'Gym', occasion: 'athletic' },
  { id: 'events', label: 'Events', occasion: 'formal' },
  { id: 'travel', label: 'Travel', occasion: 'casual' },
];

export function chipById(id: OccasionChipId | string | null | undefined): OccasionChip | null {
  if (!id) return null;
  return OCCASION_CHIPS.find((chip) => chip.id === id) ?? null;
}

/**
 * Automatic daily occasion from the user's onboarding/profile `common_occasions`.
 * Weekdays: Work -> 'work'; else Uni -> 'smart-casual'; else 'casual'.
 * Weekends: Going out -> 'smart-casual'; else 'casual'.
 * Gym, Events, and Travel are tap-only and never chosen automatically.
 */
export function pickOccasion(
  commonOccasions: readonly string[] | null | undefined,
  date: Date = new Date(),
): MuseOccasion {
  const chosen = new Set(
    (commonOccasions ?? []).map((item) => item.trim().toLowerCase()).filter(Boolean),
  );
  if (chosen.size === 0) return 'casual';

  const day = date.getDay();
  const isWeekend = day === 0 || day === 6;

  if (isWeekend) {
    if (chosen.has('going out')) return 'smart-casual';
    return 'casual';
  }

  if (chosen.has('work')) return 'work';
  if (chosen.has('uni')) return 'smart-casual';
  return 'casual';
}

export function defaultChipForOccasion(
  occasion: MuseOccasion,
  commonOccasions?: readonly string[] | null,
  date: Date = new Date(),
): OccasionChip {
  if (occasion === 'work') return OCCASION_CHIPS[1]!;
  if (occasion === 'athletic') return OCCASION_CHIPS[4]!;
  if (occasion === 'formal') return OCCASION_CHIPS[5]!;
  if (occasion === 'smart-casual') {
    const chosen = new Set(
      (commonOccasions ?? []).map((item) => item.trim().toLowerCase()).filter(Boolean),
    );
    const day = date.getDay();
    const isWeekend = day === 0 || day === 6;
    if (isWeekend && chosen.has('going out')) return OCCASION_CHIPS[3]!;
    if (chosen.has('uni')) return OCCASION_CHIPS[2]!;
    return isWeekend ? OCCASION_CHIPS[3]! : OCCASION_CHIPS[2]!;
  }
  return OCCASION_CHIPS[0]!;
}

const OCCASION_DEFAULT_LABELS: Record<string, string> = {
  casual: 'Everyday',
  work: 'Work',
  'smart-casual': 'Uni',
  athletic: 'Gym',
  formal: 'Events',
};

export function occasionChipLabel(
  occasion: string | null | undefined,
  chipId?: OccasionChipId | null,
): string {
  const chip = chipById(chipId);
  if (chip && (!occasion || chip.occasion === occasion)) {
    return chip.label;
  }
  const key = (occasion ?? '').trim().toLowerCase();
  return OCCASION_DEFAULT_LABELS[key] ?? (occasion ? occasion : 'Everyday');
}

export function formatOccasionFallback(input: {
  occasionFallback?: boolean;
  occasionRequested?: string | null;
  occasionUsed?: string | null;
  occasionChipId?: OccasionChipId | null;
}): string | null {
  if (!input.occasionFallback) return null;
  if (!input.occasionRequested || !input.occasionUsed) return null;
  const requestedLabel = occasionChipLabel(input.occasionRequested, input.occasionChipId);
  const usedLabel = occasionChipLabel(input.occasionUsed);
  return `Nothing in your closet fits ${requestedLabel} yet, so here's a ${usedLabel} look.`;
}

export type SavedDailyOccasion = {
  chipId: OccasionChipId;
  occasion: MuseOccasion;
};

export function dailyOccasionStorageKey(
  userId: string,
  dateKey = localDateKey(),
): string {
  return `daily:occasion:${userId}:${dateKey}`;
}

export async function loadTodayOccasion(
  userId: string,
  dateKey = localDateKey(),
): Promise<SavedDailyOccasion | null> {
  try {
    const raw = await AsyncStorage.getItem(dailyOccasionStorageKey(userId, dateKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedDailyOccasion>;
    const chip = chipById(parsed?.chipId);
    if (!chip) return null;
    return {
      chipId: chip.id,
      occasion: typeof parsed.occasion === 'string' ? parsed.occasion : chip.occasion,
    };
  } catch {
    return null;
  }
}

export async function saveTodayOccasion(
  userId: string,
  choice: SavedDailyOccasion,
  dateKey = localDateKey(),
): Promise<void> {
  await AsyncStorage.setItem(
    dailyOccasionStorageKey(userId, dateKey),
    JSON.stringify(choice),
  );
}

/**
 * Resolve today's active chip: user's tapped chip for today (if any) wins;
 * otherwise fall back to `pickOccasion(commonOccasions, date)`.
 */
export async function resolveTodayOccasion(
  userId: string,
  commonOccasions: readonly string[] | null | undefined,
  date: Date = new Date(),
): Promise<OccasionChip> {
  const saved = await loadTodayOccasion(userId, localDateKey(date));
  if (saved) {
    const chip = chipById(saved.chipId);
    if (chip) return chip;
  }
  const picked = pickOccasion(commonOccasions, date);
  return defaultChipForOccasion(picked, commonOccasions, date);
}

export type SwitchOccasionResult =
  | { status: 'ready'; outfit: DailyOutfitData; recommendationId: string; outfits: MuseOutfit[] }
  | { status: 'too_few_pieces'; noOutfit: NoOutfit };

/**
 * Separate code path from Shuffle: switches the daily outfit's occasion and
 * persists the choice for today only, WITHOUT sending any dislike/feedback.
 */
export async function fetchDailyOutfitForOccasion(input: {
  userId: string;
  chip: OccasionChip;
  wardrobe: ClosetGarment[];
  weather: MuseWeather;
  profile: Parameters<typeof recommendOutfits>[0]['profile'];
  date?: Date;
  dismissedPlanKey?: string | null;
  recentOutfits?: MuseRecentOutfit[];
}): Promise<SwitchOccasionResult> {
  const now = input.date ?? new Date();
  const todayKey = localDateKey(now);
  await saveTodayOccasion(
    input.userId,
    { chipId: input.chip.id, occasion: input.chip.occasion },
    todayKey,
  );

  const byId = new Map<string, ClosetGarment>();
  for (const item of input.wardrobe) byId.set(item.id, item);

  const recentOutfits =
    input.recentOutfits ??
    (await buildRecentOutfits({ userId: input.userId, targetDate: now }).catch(
      () => [] as MuseRecentOutfit[],
    ));

  const rec = await recommendOutfits({
    userId: input.userId,
    wardrobe: input.wardrobe,
    occasion: input.chip.occasion,
    weather: input.weather,
    limit: 3,
    profile: input.profile,
    recentOutfits,
  });

  const noOutfit = () =>
    whyNoOutfit({
      wardrobe: input.wardrobe,
      excluded: rec.excluded_items,
      weather: input.weather,
      chip: input.chip,
    });
  const list = rec.recommendations ?? [];
  if (
    list.length === 0 ||
    rec.status === 'empty_wardrobe' ||
    rec.status === 'insufficient_candidates'
  ) {
    return { status: 'too_few_pieces', noOutfit: noOutfit() };
  }

  const built = buildDailyOutfitFromMuse({
    outfit: list[0]!,
    recommendationId: rec.recommendation_id,
    wardrobeById: byId,
    occasion: rec.occasion_used ?? input.chip.occasion,
    occasionChipId: input.chip.id,
    occasionRequested: rec.occasion_requested ?? input.chip.occasion,
    occasionUsed: rec.occasion_used ?? input.chip.occasion,
    occasionFallback: Boolean(rec.occasion_fallback),
    weather: input.weather,
    dateKey: todayKey,
  });
  built.planned = false;
  built.planNote = null;
  built.dismissedPlanKey = input.dismissedPlanKey ?? null;

  if (built.pieces.length === 0) {
    return { status: 'too_few_pieces', noOutfit: noOutfit() };
  }

  await saveCachedDailyOutfit(input.userId, built);
  return {
    status: 'ready',
    outfit: built,
    recommendationId: rec.recommendation_id,
    outfits: list,
  };
}
