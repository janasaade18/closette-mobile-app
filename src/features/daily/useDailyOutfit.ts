import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';

import { useAuth } from '@/features/auth/AuthContext';
import { authErrorMessage } from '@/features/auth/userProfile';
import { piecesKey } from '@/features/calendar/outfits';
import { confirmReplace, tellMuse } from '@/features/calendar/placeOutfit';
import {
  fetchDay,
  saveOutfit,
  undoWorn,
  unsaveOutfit,
  wearOnDay,
} from '@/features/calendar/services/outfitsApi';
import { fetchClosetGarments } from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';
import {
  recommendOutfits,
  type MuseOutfit,
  type MuseRecentOutfit,
  type MuseWeather,
} from '@/features/muse/services/museApi';
import { logProductEventsBatch } from '@/features/shop/productEvents';
import { useTodayWeather } from '@/features/weather/useTodayWeather';

import { resolveDailyOutfit, restoreTodayPlan } from './dailyLoader';
import {
  buildDailyOutfitFromMuse,
  containsClosetGarment,
  dismissedKeyFor,
  loadCachedDailyOutfit,
  loadYesterdayDailyOutfit,
  localDateKey,
  replaceOutfitInDailyCache,
  replacePieceInDailyCache,
  saveCachedDailyOutfit,
  subscribeDailyOutfit,
  subscribeDeletedGarments,
  subscribeRestoredGarments,
} from './dailyStore';
import { syncDailyFlags } from './dailySync';
import { ONLY_OUTFIT_NOTICE, whyNoOutfit, type NoOutfit } from './noOutfit';
import {
  chipById,
  defaultChipForOccasion,
  fetchDailyOutfitForOccasion,
  formatOccasionFallback,
  pickOccasion,
  type OccasionChip,
} from './occasion';
import { buildRecentOutfits, loadRecentWornMap } from './recentOutfits';
import type {
  DailyOutfitData,
  DailyOutfitPiece,
  DailyOutfitStatus,
  DailyPieceSlot,
} from './types';

export type UseDailyOutfitResult = {
  status: DailyOutfitStatus;
  outfit: DailyOutfitData | null;
  yesterdayOutfit: DailyOutfitData | null;
  garments: ClosetGarment[];
  garmentById: Map<string, ClosetGarment>;
  wornDaysAgoById: Map<string, number>;
  weather: MuseWeather;
  placeName: string | null;
  temperature: number | null;
  condition: string | null;
  rainChance: number | null;
  hasLocation: boolean;
  weatherOff: boolean;
  weatherLoading: boolean;
  selectedChip: OccasionChip;
  changingOccasion: boolean;
  occasionFallbackMessage: string | null;
  planNotice: string | null;
  /** Why there is no outfit, for when `status` is 'too_few_pieces'. */
  noOutfit: NoOutfit;
  /** Set when shuffling found nothing but the outfit already showing. */
  shuffleNotice: string | null;
  canRestorePlan: boolean;
  shuffling: boolean;
  feedbackBusy: boolean;
  error: string | null;
  refresh: (options?: { forceNew?: boolean; silent?: boolean }) => Promise<void>;
  selectOccasion: (chip: OccasionChip) => Promise<void>;
  restorePlan: () => Promise<void>;
  shuffle: () => Promise<void>;
  replacePiece: (slot: DailyPieceSlot, piece: DailyOutfitPiece) => Promise<void>;
  replaceOutfit: (nextOutfit: DailyOutfitData) => Promise<void>;
  wearToday: () => Promise<void>;
  toggleSave: () => Promise<void>;
};

export function useDailyOutfit(): UseDailyOutfitResult {
  const { user, profile } = useAuth();
  const userId = user?.id ?? null;
  const todayWeather = useTodayWeather({ includeForecast: false, autoFetch: false });
  const { refresh: refreshWeather } = todayWeather;

  const [status, setStatus] = useState<DailyOutfitStatus>('loading');
  const [outfit, setOutfit] = useState<DailyOutfitData | null>(null);
  const [yesterdayOutfit, setYesterdayOutfit] = useState<DailyOutfitData | null>(null);
  const [garments, setGarments] = useState<ClosetGarment[]>([]);
  const [wornDaysAgoById, setWornDaysAgoById] = useState<Map<string, number>>(() => new Map());
  const [selectedChip, setSelectedChip] = useState<OccasionChip>(() => {
    const picked = pickOccasion(profile?.common_occasions, new Date());
    return defaultChipForOccasion(picked, profile?.common_occasions, new Date());
  });
  const [changingOccasion, setChangingOccasion] = useState(false);
  const [planNotice, setPlanNotice] = useState<string | null>(null);
  const [noOutfit, setNoOutfit] = useState<NoOutfit>(() => whyNoOutfit({ wardrobe: [], chip: selectedChip }));
  const [shuffleNotice, setShuffleNotice] = useState<string | null>(null);
  const [hasTodayPlan, setHasTodayPlan] = useState(false);
  const [shuffling, setShuffling] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedChipRef = useRef<OccasionChip>(selectedChip);
  selectedChipRef.current = selectedChip;
  const loadedDateKeyRef = useRef<string>(localDateKey());

  const candidatesRef = useRef<{
    recommendationId: string;
    outfits: MuseOutfit[];
    index: number;
    occasionRequested?: string;
    occasionUsed?: string;
    occasionFallback?: boolean;
  }>({ recommendationId: '', outfits: [], index: 0 });
  const seenOutfitIdsRef = useRef<Set<string>>(new Set());
  const weatherRef = useRef<MuseWeather>({});

  const garmentById = useMemo(() => {
    const map = new Map<string, ClosetGarment>();
    for (const item of garments) {
      map.set(item.id, item);
    }
    return map;
  }, [garments]);

  useEffect(() => {
    if (!userId) return;
    return subscribeDailyOutfit(userId, (next) => {
      if (next) {
        setOutfit(next);
        const chip = chipById(next.occasionChipId);
        if (chip) {
          selectedChipRef.current = chip;
          setSelectedChip(chip);
        }
        setStatus('ready');
        setError(null);
      }
    });
  }, [userId]);

  const load = useCallback(
    async (options?: { forceNew?: boolean; silent?: boolean }) => {
      if (!userId) {
        setOutfit(null);
        setGarments([]);
        setStatus('too_few_pieces');
        return;
      }

      if (!options?.forceNew && !options?.silent) {
        setStatus('loading');
      }
      setError(null);
      setShuffleNotice(null);

      const now = new Date();
      const todayKey = localDateKey(now);
      loadedDateKeyRef.current = todayKey;

      try {
        const [rows, wx, recentWorn] = await Promise.all([
          fetchClosetGarments(userId),
          refreshWeather({ includeForecast: false }),
          loadRecentWornMap(userId, now),
        ]);
        setGarments(rows);
        setWornDaysAgoById(recentWorn);
        weatherRef.current = wx.weather;

        const resolved = await resolveDailyOutfit({
          userId,
          wardrobe: rows,
          weather: wx.weather,
          weatherOff: wx.weatherOff,
          profile,
          forceNew: options?.forceNew,
          date: now,
        });

        selectedChipRef.current = resolved.chip;
        setSelectedChip(resolved.chip);
        setPlanNotice(resolved.planNotice);
        setHasTodayPlan(resolved.hasTodayPlan);

        if (resolved.status === 'too_few_pieces') {
          setOutfit(null);
          setNoOutfit(resolved.noOutfit);
          setStatus('too_few_pieces');
          return;
        }

        if (resolved.outfits?.length && resolved.recommendationId) {
          candidatesRef.current = {
            recommendationId: resolved.recommendationId,
            outfits: resolved.outfits,
            index: 0,
            occasionRequested: resolved.outfit.occasionRequested,
            occasionUsed: resolved.outfit.occasionUsed,
            occasionFallback: resolved.outfit.occasionFallback,
          };
          seenOutfitIdsRef.current = new Set([resolved.outfit.outfitId]);
        }

        const dailyMarketIds = resolved.outfit.pieces
          .filter((piece) => piece.source === 'shop')
          .map((piece) => piece.id);
        if (dailyMarketIds.length) {
          void logProductEventsBatch(dailyMarketIds, 'muse_suggested', 'daily');
        }

        setOutfit(resolved.outfit);
        setYesterdayOutfit(null);
        setStatus('ready');
        void syncDailyFlags(userId);
      } catch (err) {
        // Offline: keep showing today's saved outfit if we have one.
        const savedToday = await loadCachedDailyOutfit(userId, todayKey);
        if (savedToday && savedToday.pieces.length > 0) {
          setOutfit(savedToday);
          setYesterdayOutfit(null);
          setStatus('ready');
          return;
        }
        setError(authErrorMessage(err));
        const fallback = await loadYesterdayDailyOutfit(userId);
        setYesterdayOutfit(fallback);
        setStatus('error');
      }
    },
    [userId, refreshWeather, profile],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!userId) return;
    return subscribeDeletedGarments(userId, (garmentId) => {
      setGarments((current) => current.filter((garment) => garment.id !== garmentId));
      const pool = candidatesRef.current;
      const remaining = pool.outfits.filter((candidate) => !candidate.items.includes(garmentId));
      if (remaining.length !== pool.outfits.length) {
        candidatesRef.current = { recommendationId: '', outfits: [], index: 0 };
      }
      // TodayOutfitScreen reloads itself; Home reloads when it is focused again.
      setOutfit((current) => (containsClosetGarment(current, garmentId) ? null : current));
      setYesterdayOutfit((current) => (containsClosetGarment(current, garmentId) ? null : current));
    });
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    return subscribeRestoredGarments(userId, () => {
      void load({ silent: true });
    });
  }, [userId, load]);

  // Reload automatically when the app returns to foreground on a new local date.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && localDateKey() !== loadedDateKeyRef.current) {
        void load();
      }
    });
    return () => sub.remove();
  }, [load]);

  const selectOccasion = useCallback(
    async (chip: OccasionChip) => {
      if (!userId || changingOccasion) return;
      selectedChipRef.current = chip;
      setSelectedChip(chip);
      setChangingOccasion(true);
      setShuffleNotice(null);
      setError(null);
      try {
        const rows = garments.length ? garments : await fetchClosetGarments(userId);
        if (!garments.length) setGarments(rows);
        if (rows.length === 0) {
          setOutfit(null);
          setNoOutfit(whyNoOutfit({ wardrobe: [], chip }));
          setStatus('too_few_pieces');
          return;
        }

        const dismissedPlanKey = dismissedKeyFor(outfit);

        const result = await fetchDailyOutfitForOccasion({
          userId,
          chip,
          wardrobe: rows,
          weather: weatherRef.current,
          profile,
          dismissedPlanKey,
        });

        if (result.status === 'too_few_pieces') {
          setOutfit(null);
          setNoOutfit(result.noOutfit);
          setStatus('too_few_pieces');
          return;
        }

        candidatesRef.current = {
          recommendationId: result.recommendationId,
          outfits: result.outfits,
          index: 0,
          occasionRequested: result.outfit.occasionRequested,
          occasionUsed: result.outfit.occasionUsed,
          occasionFallback: result.outfit.occasionFallback,
        };
        seenOutfitIdsRef.current = new Set([result.outfit.outfitId]);
        setOutfit(result.outfit);
        setYesterdayOutfit(null);
        setStatus('ready');
        void syncDailyFlags(userId);
      } catch (err) {
        setError(authErrorMessage(err));
      } finally {
        setChangingOccasion(false);
      }
    },
    [userId, changingOccasion, garments, outfit, profile],
  );

  const restorePlan = useCallback(async () => {
    if (!userId) return;
    setError(null);
    try {
      const rows = garments.length ? garments : await fetchClosetGarments(userId);
      if (!garments.length) setGarments(rows);
      const restored = await restoreTodayPlan({
        userId,
        wardrobe: rows,
        weather: weatherRef.current,
        profile,
      });
      if (!restored.ok) {
        if (restored.notice) setPlanNotice(restored.notice);
        setHasTodayPlan(false);
        return;
      }
      selectedChipRef.current = restored.chip;
      setSelectedChip(restored.chip);
      setPlanNotice(null);
      setHasTodayPlan(true);
      setOutfit(restored.outfit);
      setYesterdayOutfit(null);
      setStatus('ready');
    } catch (err) {
      setError(authErrorMessage(err));
    }
  }, [userId, garments, profile]);

  const shuffle = useCallback(async () => {
    if (!userId || shuffling) return;
    setShuffling(true);
    setShuffleNotice(null);
    setError(null);
    try {
      const activeChip = selectedChipRef.current;
      const skipped = outfit;
      const dismissedPlanKey = dismissedKeyFor(skipped);

      const pool = candidatesRef.current;
      const nextIndex = pool.index + 1;

      if (nextIndex < pool.outfits.length) {
        pool.index = nextIndex;
        const candidate = pool.outfits[nextIndex]!;
        seenOutfitIdsRef.current.add(candidate.outfit_id);
        const built = buildDailyOutfitFromMuse({
          outfit: candidate,
          recommendationId: pool.recommendationId,
          wardrobeById: garmentById,
          occasion: pool.occasionUsed ?? activeChip.occasion,
          occasionChipId: activeChip.id,
          occasionRequested: pool.occasionRequested ?? activeChip.occasion,
          occasionUsed: pool.occasionUsed ?? activeChip.occasion,
          occasionFallback: Boolean(pool.occasionFallback),
          weather: weatherRef.current,
        });
        built.planned = false;
        built.planNote = null;
        built.dismissedPlanKey = dismissedPlanKey;
        await saveCachedDailyOutfit(userId, built);
        setOutfit(built);
        setStatus('ready');
        void syncDailyFlags(userId);
        return;
      }

      const [rows, recentOutfits] = await Promise.all([
        garments.length ? Promise.resolve(garments) : fetchClosetGarments(userId),
        buildRecentOutfits({ userId }).catch(() => [] as MuseRecentOutfit[]),
      ]);
      const byId = new Map<string, ClosetGarment>();
      for (const item of rows) byId.set(item.id, item);

      const avoidIds = skipped
        ? skipped.pieces.filter((p) => p.source === 'closet').map((p) => p.id)
        : [];

      let rec = await recommendOutfits({
        userId,
        wardrobe: rows,
        occasion: activeChip.occasion,
        weather: weatherRef.current,
        limit: 3,
        profile,
        recentOutfits,
        preferencesOverride: avoidIds.length ? { avoid_garment_ids: avoidIds } : undefined,
      });

      if (!rec.recommendations?.length && avoidIds.length) {
        rec = await recommendOutfits({
          userId,
          wardrobe: rows,
          occasion: activeChip.occasion,
          weather: weatherRef.current,
          limit: 3,
          profile,
          recentOutfits,
        });
      }

      const fresh = rec.recommendations ?? [];
      if (!fresh.length) {
        setNoOutfit(
          whyNoOutfit({
            wardrobe: rows,
            excluded: rec.excluded_items,
            weather: weatherRef.current,
            chip: activeChip,
          }),
        );
        setStatus('too_few_pieces');
        return;
      }

      // Nothing counts as seen after a restart, so also skip what is on screen.
      const shownKey = skipped ? piecesKey(skipped.pieces) : null;
      const isShown = (item: MuseOutfit) =>
        piecesKey(item.items.map((id) => ({ id }))) === shownKey;
      const picked =
        fresh.find((item) => !seenOutfitIdsRef.current.has(item.outfit_id) && !isShown(item)) ??
        fresh.find((item) => !isShown(item)) ??
        fresh[0]!;
      if (isShown(picked)) {
        setShuffleNotice(ONLY_OUTFIT_NOTICE);
        return;
      }
      const pickedIdx = Math.max(
        0,
        fresh.findIndex((item) => item.outfit_id === picked.outfit_id),
      );
      candidatesRef.current = {
        recommendationId: rec.recommendation_id,
        outfits: fresh,
        index: pickedIdx,
        occasionRequested: rec.occasion_requested ?? activeChip.occasion,
        occasionUsed: rec.occasion_used ?? activeChip.occasion,
        occasionFallback: Boolean(rec.occasion_fallback),
      };
      seenOutfitIdsRef.current.add(picked.outfit_id);

      const built = buildDailyOutfitFromMuse({
        outfit: picked,
        recommendationId: rec.recommendation_id,
        wardrobeById: byId,
        occasion: rec.occasion_used ?? activeChip.occasion,
        occasionChipId: activeChip.id,
        occasionRequested: rec.occasion_requested ?? activeChip.occasion,
        occasionUsed: rec.occasion_used ?? activeChip.occasion,
        occasionFallback: Boolean(rec.occasion_fallback),
        weather: weatherRef.current,
      });
      built.planned = false;
      built.planNote = null;
      built.dismissedPlanKey = dismissedPlanKey;
      await saveCachedDailyOutfit(userId, built);
      setOutfit(built);
      setStatus('ready');
      void syncDailyFlags(userId);
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setShuffling(false);
    }
  }, [userId, shuffling, outfit, garmentById, garments, profile]);

  const replacePiece = useCallback(
    async (slot: DailyPieceSlot, piece: DailyOutfitPiece) => {
      if (!userId) return;
      const updated = await replacePieceInDailyCache(userId, slot, piece);
      if (updated) {
        setOutfit(updated);
        setStatus('ready');
      }
    },
    [userId],
  );

  const replaceOutfit = useCallback(
    async (nextOutfit: DailyOutfitData) => {
      if (!userId) return;
      const updated = await replaceOutfitInDailyCache(userId, nextOutfit);
      setOutfit(updated);
      setStatus('ready');
    },
    [userId],
  );

  /**
   * Save the account's copy first, then the phone's, and tell Muse in the
   * background: Muse being down must not lose what the user wore or saved.
   */
  const runOutfitAction = useCallback(
    async (title: string, action: (id: string, shown: DailyOutfitData) => Promise<DailyOutfitData | null>) => {
      // When today's outfit failed to load, yesterday's is on screen.
      const shown = outfit ?? yesterdayOutfit;
      if (!userId || !shown || feedbackBusy) return;
      setFeedbackBusy(true);
      try {
        const next = await action(userId, shown);
        if (next?.isYesterdayFallback) {
          setYesterdayOutfit(next);
        } else if (next) {
          await saveCachedDailyOutfit(userId, next);
          setOutfit(next);
          setYesterdayOutfit(null);
          setStatus('ready');
        }
      } catch (err) {
        Alert.alert(title, authErrorMessage(err));
      } finally {
        setFeedbackBusy(false);
      }
    },
    [userId, outfit, yesterdayOutfit, feedbackBusy],
  );

  const wearToday = useCallback(
    () =>
      runOutfitAction('Could not update today', async (id, shown) => {
        // Read the date now: the app may have been open since before midnight.
        const today = localDateKey();
        const next = { ...shown, dateKey: today, isYesterdayFallback: false };
        const existing = await fetchDay(id, today);
        const shownKey =
          shown.worn && shown.wornPiecesKey ? shown.wornPiecesKey : piecesKey(shown.pieces);
        const same = existing && piecesKey(existing.pieces) === shownKey;

        if (shown.worn && shown.dateKey === today) {
          if (same && existing.status === 'worn') await undoWorn(id, existing);
          return { ...next, worn: false };
        }
        if (existing?.status === 'planned' && !same && !(await confirmReplace(existing))) {
          return null;
        }
        await wearOnDay(id, today, shown, existing);
        tellMuse(id, shown, 'worn');
        return { ...next, worn: true };
      }),
    [runOutfitAction],
  );

  const toggleSave = useCallback(
    () =>
      runOutfitAction('Could not save this outfit', async (id, shown) => {
        if (shown.saved) {
          await unsaveOutfit(id, shown.pieces);
          return { ...shown, saved: false };
        }
        await saveOutfit(id, 'daily', shown);
        tellMuse(id, shown, 'save');
        return { ...shown, saved: true };
      }),
    [runOutfitAction],
  );

  const occasionFallbackMessage = useMemo(
    () =>
      outfit
        ? formatOccasionFallback({
            occasionFallback: outfit.occasionFallback,
            occasionRequested: outfit.occasionRequested,
            occasionUsed: outfit.occasionUsed,
            occasionChipId: outfit.occasionChipId ?? selectedChip.id,
          })
        : null,
    [outfit, selectedChip.id],
  );

  const canRestorePlan = Boolean(
    (hasTodayPlan || outfit?.dismissedPlanKey) && outfit && !outfit.planned,
  );

  return {
    status,
    outfit,
    yesterdayOutfit,
    garments,
    garmentById,
    wornDaysAgoById,
    weather: todayWeather.weather,
    placeName: todayWeather.placeName,
    temperature: todayWeather.temperature,
    condition: todayWeather.condition,
    rainChance: todayWeather.rainChance,
    hasLocation: todayWeather.hasLocation,
    weatherOff: todayWeather.weatherOff,
    weatherLoading: todayWeather.loading,
    selectedChip,
    changingOccasion,
    occasionFallbackMessage,
    planNotice,
    noOutfit,
    shuffleNotice,
    canRestorePlan,
    shuffling,
    feedbackBusy,
    error,
    refresh: load,
    selectOccasion,
    restorePlan,
    shuffle,
    replacePiece,
    replaceOutfit,
    wearToday,
    toggleSave,
  };
}
