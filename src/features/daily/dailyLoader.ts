import type { ClosetteUserProfile } from '@/features/auth/types';
import { localDateKey } from '@/features/calendar/dates';
import { piecesKey } from '@/features/calendar/outfits';
import { fetchDay, isOutfitSaved } from '@/features/calendar/services/outfitsApi';
import type { OutfitDay } from '@/features/calendar/types';
import { fetchActiveCatalog } from '@/features/catalog/api';
import type { ClosetGarment } from '@/features/closet/types';
import {
  recommendOutfits,
  type MuseOutfit,
  type MuseRecentOutfit,
  type MuseWeather,
} from '@/features/muse/services/museApi';

import {
  buildDailyOutfitFromMuse,
  isDismissed,
  loadCachedDailyOutfit,
  saveCachedDailyOutfit,
} from './dailyStore';
import {
  chipById,
  defaultChipForOccasion,
  resolveTodayOccasion,
  type OccasionChip,
} from './occasion';
import { whyNoOutfit, type NoOutfit } from './noOutfit';
import { buildRecentOutfits } from './recentOutfits';
import { sortDailyPieces, type DailyOutfitData, type DailyOutfitPiece } from './types';

export const MISSING_PLAN_PIECE_NOTICE =
  "A piece from today's plan is no longer in your closet.";

export type BuiltPlanResult =
  | { ok: true; outfit: DailyOutfitData; chip: OccasionChip }
  | { ok: false; reason: 'missing_closet_piece' };

export function buildDailyOutfitFromPlan(input: {
  plan: OutfitDay;
  wardrobeById: Map<string, ClosetGarment>;
  activeShopIds?: Set<string> | null;
  weather?: MuseWeather;
  commonOccasions?: readonly string[] | null;
  date?: Date;
  saved?: boolean;
}): BuiltPlanResult {
  const now = input.date ?? new Date();
  const hydratedPieces: DailyOutfitPiece[] = [];

  for (const piece of input.plan.pieces) {
    if (piece.source === 'closet') {
      const garment = input.wardrobeById.get(piece.id);
      if (!garment || garment.trashed_at) {
        // Worn days stay visible; pieces that are gone are left out.
        if (input.plan.status === 'worn') continue;
        return { ok: false, reason: 'missing_closet_piece' };
      }
      hydratedPieces.push({
        ...piece,
        imageUrl: garment.cutout_url ?? piece.imageUrl,
        shopUnavailable: false,
      });
    } else {
      const unavailable =
        input.activeShopIds != null && !input.activeShopIds.has(piece.id);
      hydratedPieces.push({
        ...piece,
        shopUnavailable: unavailable,
      });
    }
  }

  const occasion = input.plan.occasion ?? 'casual';
  const chip = defaultChipForOccasion(occasion, input.commonOccasions, now);
  const outfit: DailyOutfitData = {
    dateKey: input.plan.day,
    recommendationId: input.plan.recommendationId ?? '',
    outfitId: input.plan.outfitId ?? '',
    pieces: sortDailyPieces(hydratedPieces),
    reason: input.plan.note?.trim() || 'Planned for today.',
    reasons: input.plan.note?.trim() ? [input.plan.note.trim()] : [],
    score: null,
    occasion,
    occasionChipId: chip.id,
    occasionRequested: occasion,
    occasionUsed: occasion,
    occasionFallback: false,
    weather: input.weather,
    worn: input.plan.status === 'worn',
    saved: Boolean(input.saved),
    planned: input.plan.status === 'planned' || input.plan.wasPlanned,
    planNote: input.plan.note ?? null,
    dismissedPlanKey: null,
  };

  if (input.plan.status === 'worn' && hydratedPieces.length !== input.plan.pieces.length) {
    outfit.wornPiecesKey = piecesKey(input.plan.pieces);
  }
  return { ok: true, outfit, chip };
}

export type ResolveDailyResult =
  | {
      status: 'ready';
      outfit: DailyOutfitData;
      chip: OccasionChip;
      planNotice: string | null;
      hasTodayPlan: boolean;
      recommendationId?: string;
      outfits?: MuseOutfit[];
    }
  | {
      status: 'too_few_pieces';
      noOutfit: NoOutfit;
      chip: OccasionChip;
      planNotice: string | null;
      hasTodayPlan: boolean;
    };

export async function resolveDailyOutfit(input: {
  userId: string;
  wardrobe: ClosetGarment[];
  weather: MuseWeather;
  weatherOff?: boolean;
  profile: ClosetteUserProfile | null;
  forceNew?: boolean;
  date?: Date;
  deps?: {
    fetchDay?: typeof fetchDay;
    fetchActiveShopIds?: () => Promise<Set<string> | null>;
    isOutfitSaved?: typeof isOutfitSaved;
    buildRecent?: () => Promise<MuseRecentOutfit[]>;
    recommend?: typeof recommendOutfits;
  };
}): Promise<ResolveDailyResult> {
  const now = input.date ?? new Date();
  const todayKey = localDateKey(now);
  const byId = new Map<string, ClosetGarment>();
  for (const item of input.wardrobe) byId.set(item.id, item);

  const activeChip = await resolveTodayOccasion(
    input.userId,
    input.profile?.common_occasions,
    now,
  );

  const fetchDayFn = input.deps?.fetchDay ?? fetchDay;
  const isSavedFn = input.deps?.isOutfitSaved ?? isOutfitSaved;
  const recommendFn = input.deps?.recommend ?? recommendOutfits;
  const fetchShopIdsFn =
    input.deps?.fetchActiveShopIds ??
    (async () => {
      try {
        const products = await fetchActiveCatalog();
        return new Set(products.map((p) => p.id));
      } catch {
        return null;
      }
    });

  const [calendarDay, cached] = await Promise.all([
    fetchDayFn(input.userId, todayKey).catch(() => null),
    loadCachedDailyOutfit(input.userId, todayKey),
  ]);

  const hasPlanDay = Boolean(
    calendarDay &&
      calendarDay.pieces.length > 0 &&
      (calendarDay.status === 'planned' || calendarDay.wasPlanned),
  );
  const planKey = hasPlanDay && calendarDay ? piecesKey(calendarDay.pieces) : null;
  const planDismissed = isDismissed(calendarDay, cached?.dismissedPlanKey);

  let planNotice: string | null = null;
  let brokenPlanKey: string | null = null;

  // 1) Planned outfit first (unless dismissed or forceNew).
  if (!input.forceNew && calendarDay && calendarDay.pieces.length > 0 && !planDismissed) {
    const isPlanOrWorn =
      calendarDay.status === 'planned' ||
      calendarDay.status === 'worn' ||
      calendarDay.wasPlanned;
    if (isPlanOrWorn) {
      const hasShopPiece = calendarDay.pieces.some((p) => p.source === 'shop');
      const [activeShopIds, saved] = await Promise.all([
        hasShopPiece ? fetchShopIdsFn() : Promise.resolve(null),
        isSavedFn(input.userId, calendarDay.pieces).catch(() => false),
      ]);
      const builtPlan = buildDailyOutfitFromPlan({
        plan: calendarDay,
        wardrobeById: byId,
        activeShopIds,
        weather: input.weather,
        commonOccasions: input.profile?.common_occasions,
        date: now,
        saved,
      });

      if (builtPlan.ok) {
        await saveCachedDailyOutfit(input.userId, builtPlan.outfit);
        return {
          status: 'ready',
          outfit: builtPlan.outfit,
          chip: builtPlan.chip,
          planNotice: null,
          hasTodayPlan: hasPlanDay,
        };
      }

      if (builtPlan.reason === 'missing_closet_piece') {
        planNotice = MISSING_PLAN_PIECE_NOTICE;
        brokenPlanKey = planKey;
      }
    }
  }

  if (input.wardrobe.length === 0) {
    return {
      status: 'too_few_pieces',
      noOutfit: whyNoOutfit({ wardrobe: input.wardrobe, weather: input.weather, chip: activeChip }),
      chip: activeChip,
      planNotice,
      hasTodayPlan: hasPlanDay && !brokenPlanKey,
    };
  }

  // 2) Saved daily outfit (dailyStore).
  if (!input.forceNew && cached && cached.pieces.length > 0) {
    const cachedMatchesBrokenPlan =
      brokenPlanKey != null && piecesKey(cached.pieces) === brokenPlanKey;
    const allClosetPiecesExist = cached.pieces.every(
      (piece) => piece.source !== 'closet' || byId.has(piece.id),
    );
    const sameOccasion =
      cached.occasionChipId
        ? cached.occasionChipId === activeChip.id || Boolean(cached.dismissedPlanKey)
        : (cached.occasionRequested ?? cached.occasion) === activeChip.occasion;

    if (!cachedMatchesBrokenPlan && allClosetPiecesExist && sameOccasion) {
      const hydratedPieces = cached.pieces.map((piece) => {
        if (piece.source !== 'closet') return piece;
        const g = byId.get(piece.id);
        return g ? { ...piece, imageUrl: g.cutout_url ?? piece.imageUrl } : piece;
      });
      // Remember the new pictures too. The bookmark check and offline starts read
      // the phone's copy, and would put a cutout from before "Fix cutout" back.
      if (hydratedPieces.some((piece, index) => piece.imageUrl !== cached.pieces[index]?.imageUrl)) {
        await saveCachedDailyOutfit(input.userId, { ...cached, pieces: hydratedPieces }).catch(() => undefined);
      }
      const chip = chipById(cached.occasionChipId) ?? activeChip;
      const hydrated: DailyOutfitData = {
        ...cached,
        occasionChipId: chip.id,
        pieces: hydratedPieces,
        weather:
          input.weatherOff || Object.keys(input.weather).length
            ? input.weather
            : cached.weather,
      };
      return {
        status: 'ready',
        outfit: hydrated,
        chip,
        planNotice,
        hasTodayPlan: hasPlanDay && !brokenPlanKey,
      };
    }
  }

  // 3) Muse (with 7-day recent_outfits history; never blocks if history fails).
  const recentOutfits = await (
    input.deps?.buildRecent ??
    (() => buildRecentOutfits({ userId: input.userId, targetDate: now }))
  )().catch(() => [] as MuseRecentOutfit[]);

  const rec = await recommendFn({
    userId: input.userId,
    wardrobe: input.wardrobe,
    occasion: activeChip.occasion,
    weather: input.weather,
    limit: 3,
    profile: input.profile,
    recentOutfits,
  });

  const list = rec.recommendations ?? [];
  if (
    list.length === 0 ||
    rec.status === 'empty_wardrobe' ||
    rec.status === 'insufficient_candidates'
  ) {
    return {
      status: 'too_few_pieces',
      noOutfit: whyNoOutfit({
        wardrobe: input.wardrobe,
        excluded: rec.excluded_items,
        weather: input.weather,
        chip: activeChip,
      }),
      chip: activeChip,
      planNotice,
      hasTodayPlan: hasPlanDay && !brokenPlanKey,
    };
  }

  const built = buildDailyOutfitFromMuse({
    outfit: list[0]!,
    recommendationId: rec.recommendation_id,
    wardrobeById: byId,
    occasion: rec.occasion_used ?? activeChip.occasion,
    occasionChipId: activeChip.id,
    occasionRequested: rec.occasion_requested ?? activeChip.occasion,
    occasionUsed: rec.occasion_used ?? activeChip.occasion,
    occasionFallback: Boolean(rec.occasion_fallback),
    weather: input.weather,
    dateKey: todayKey,
  });
  built.planned = false;
  built.planNote = null;
  built.dismissedPlanKey = cached?.dismissedPlanKey ?? null;

  if (built.pieces.length === 0) {
    return {
      status: 'too_few_pieces',
      noOutfit: whyNoOutfit({
        wardrobe: input.wardrobe,
        excluded: rec.excluded_items,
        weather: input.weather,
        chip: activeChip,
      }),
      chip: activeChip,
      planNotice,
      hasTodayPlan: hasPlanDay && !brokenPlanKey,
    };
  }

  await saveCachedDailyOutfit(input.userId, built);
  return {
    status: 'ready',
    outfit: built,
    chip: activeChip,
    planNotice,
    hasTodayPlan: hasPlanDay && !brokenPlanKey,
    recommendationId: rec.recommendation_id,
    outfits: list,
  };
}

export async function restoreTodayPlan(input: {
  userId: string;
  wardrobe: ClosetGarment[];
  weather: MuseWeather;
  profile: ClosetteUserProfile | null;
  date?: Date;
  deps?: {
    fetchDay?: typeof fetchDay;
    fetchActiveShopIds?: () => Promise<Set<string> | null>;
    isOutfitSaved?: typeof isOutfitSaved;
  };
}): Promise<{ ok: true; outfit: DailyOutfitData; chip: OccasionChip } | { ok: false; notice: string | null }> {
  const now = input.date ?? new Date();
  const todayKey = localDateKey(now);
  const fetchDayFn = input.deps?.fetchDay ?? fetchDay;
  const isSavedFn = input.deps?.isOutfitSaved ?? isOutfitSaved;
  const fetchShopIdsFn =
    input.deps?.fetchActiveShopIds ??
    (async () => {
      try {
        const products = await fetchActiveCatalog();
        return new Set(products.map((p) => p.id));
      } catch {
        return null;
      }
    });

  const plan = await fetchDayFn(input.userId, todayKey).catch(() => null);
  if (!plan || plan.pieces.length === 0) {
    return { ok: false, notice: null };
  }

  const byId = new Map<string, ClosetGarment>();
  for (const item of input.wardrobe) byId.set(item.id, item);

  const hasShopPiece = plan.pieces.some((p) => p.source === 'shop');
  const [activeShopIds, saved] = await Promise.all([
    hasShopPiece ? fetchShopIdsFn() : Promise.resolve(null),
    isSavedFn(input.userId, plan.pieces).catch(() => false),
  ]);

  const built = buildDailyOutfitFromPlan({
    plan,
    wardrobeById: byId,
    activeShopIds,
    weather: input.weather,
    commonOccasions: input.profile?.common_occasions,
    date: now,
    saved,
  });

  if (!built.ok) {
    return { ok: false, notice: MISSING_PLAN_PIECE_NOTICE };
  }

  await saveCachedDailyOutfit(input.userId, built.outfit);
  return { ok: true, outfit: built.outfit, chip: built.chip };
}
