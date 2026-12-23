import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';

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
  sendOutfitFeedback,
  type MuseOutfit,
  type MuseWeather,
} from '@/features/muse/services/museApi';
import { logProductEventsBatch } from '@/features/shop/productEvents';
import { useTodayWeather } from '@/features/weather/useTodayWeather';

import {
  buildDailyOutfitFromMuse,
  loadCachedDailyOutfit,
  loadYesterdayDailyOutfit,
  localDateKey,
  replaceOutfitInDailyCache,
  replacePieceInDailyCache,
  saveCachedDailyOutfit,
  subscribeDailyOutfit,
} from './dailyStore';
import { restoreWornToday, syncDailyFlags } from './dailySync';
import {
  chipById,
  defaultChipForOccasion,
  fetchDailyOutfitForOccasion,
  formatOccasionFallback,
  pickOccasion,
  resolveTodayOccasion,
  type OccasionChip,
} from './occasion';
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
  shuffling: boolean;
  feedbackBusy: boolean;
  error: string | null;
  refresh: (options?: { forceNew?: boolean }) => Promise<void>;
  selectOccasion: (chip: OccasionChip) => Promise<void>;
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
  const [selectedChip, setSelectedChip] = useState<OccasionChip>(() => {
    const picked = pickOccasion(profile?.common_occasions, new Date());
    return defaultChipForOccasion(picked, profile?.common_occasions, new Date());
  });
  const [changingOccasion, setChangingOccasion] = useState(false);
  const [shuffling, setShuffling] = useState(false);
  const [feedbackBusy, setFeedbackBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedChipRef = useRef<OccasionChip>(selectedChip);
  selectedChipRef.current = selectedChip;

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
    async (options?: { forceNew?: boolean }) => {
      if (!userId) {
        setOutfit(null);
        setGarments([]);
        setStatus('too_few_pieces');
        return;
      }

      if (!options?.forceNew) {
        setStatus('loading');
      }
      setError(null);

      try {
        const now = new Date();
        const todayKey = localDateKey(now);
        const [rows, wx, activeChip] = await Promise.all([
          fetchClosetGarments(userId),
          refreshWeather({ includeForecast: false }),
          resolveTodayOccasion(userId, profile?.common_occasions, now),
        ]);
        setGarments(rows);
        weatherRef.current = wx.weather;
        selectedChipRef.current = activeChip;
        setSelectedChip(activeChip);

        const byId = new Map<string, ClosetGarment>();
        for (const item of rows) byId.set(item.id, item);

        if (rows.length === 0) {
          setOutfit(null);
          setStatus('too_few_pieces');
          return;
        }

        if (!options?.forceNew) {
          const cached = await loadCachedDailyOutfit(userId, todayKey);
          const sameOccasion =
            cached &&
            (cached.occasionChipId
              ? cached.occasionChipId === activeChip.id
              : (cached.occasionRequested ?? cached.occasion) === activeChip.occasion);
          if (cached && sameOccasion && cached.pieces.length > 0) {
            const allClosetPiecesExist = cached.pieces.every(
              (piece) => piece.source !== 'closet' || byId.has(piece.id),
            );
            if (allClosetPiecesExist) {
              const hydratedPieces = cached.pieces.map((piece) => {
                if (piece.source !== 'closet') return piece;
                const g = byId.get(piece.id);
                return g
                  ? { ...piece, imageUrl: g.cutout_url ?? piece.imageUrl }
                  : piece;
              });
              const hydrated: DailyOutfitData = {
                ...cached,
                occasionChipId: cached.occasionChipId ?? activeChip.id,
                pieces: hydratedPieces,
                weather: wx.weatherOff || Object.keys(wx.weather).length ? wx.weather : cached.weather,
              };
              setOutfit(hydrated);
              setYesterdayOutfit(null);
              setStatus('ready');
              void syncDailyFlags(userId);
              return;
            }
          }

          // New phone or reinstalled app: show what was already worn today.
          const worn = await restoreWornToday(userId).catch(() => null);
          if (worn?.pieces.every((piece) => piece.source !== 'closet' || byId.has(piece.id))) {
            await saveCachedDailyOutfit(userId, worn);
            setOutfit(worn);
            setYesterdayOutfit(null);
            setStatus('ready');
            return;
          }
        }

        const rec = await recommendOutfits({
          userId,
          wardrobe: rows,
          occasion: activeChip.occasion,
          weather: wx.weather,
          limit: 3,
          profile,
        });

        const list = rec.recommendations ?? [];
        if (
          list.length === 0 ||
          rec.status === 'empty_wardrobe' ||
          rec.status === 'insufficient_candidates'
        ) {
          setOutfit(null);
          setStatus('too_few_pieces');
          return;
        }

        candidatesRef.current = {
          recommendationId: rec.recommendation_id,
          outfits: list,
          index: 0,
          occasionRequested: rec.occasion_requested ?? activeChip.occasion,
          occasionUsed: rec.occasion_used ?? activeChip.occasion,
          occasionFallback: Boolean(rec.occasion_fallback),
        };
        seenOutfitIdsRef.current = new Set([list[0]!.outfit_id]);

        const built = buildDailyOutfitFromMuse({
          outfit: list[0]!,
          recommendationId: rec.recommendation_id,
          wardrobeById: byId,
          occasion: rec.occasion_used ?? activeChip.occasion,
          occasionChipId: activeChip.id,
          occasionRequested: rec.occasion_requested ?? activeChip.occasion,
          occasionUsed: rec.occasion_used ?? activeChip.occasion,
          occasionFallback: Boolean(rec.occasion_fallback),
          weather: wx.weather,
          dateKey: todayKey,
        });

        if (built.pieces.length === 0) {
          setOutfit(null);
          setStatus('too_few_pieces');
          return;
        }

        await saveCachedDailyOutfit(userId, built);
        const dailyMarketIds = built.pieces
          .filter((piece) => piece.source === 'shop')
          .map((piece) => piece.id);
        if (dailyMarketIds.length) {
          void logProductEventsBatch(dailyMarketIds, 'muse_suggested', 'daily');
        }
        setOutfit(built);
        setYesterdayOutfit(null);
        setStatus('ready');
      } catch (err) {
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

  const selectOccasion = useCallback(
    async (chip: OccasionChip) => {
      if (!userId || changingOccasion) return;
      selectedChipRef.current = chip;
      setSelectedChip(chip);
      setChangingOccasion(true);
      setError(null);
      try {
        const rows = garments.length ? garments : await fetchClosetGarments(userId);
        if (!garments.length) setGarments(rows);
        if (rows.length === 0) {
          setOutfit(null);
          setStatus('too_few_pieces');
          return;
        }

        const result = await fetchDailyOutfitForOccasion({
          userId,
          chip,
          wardrobe: rows,
          weather: weatherRef.current,
          profile,
        });

        if (result.status === 'too_few_pieces') {
          setOutfit(null);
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
    [userId, changingOccasion, garments, profile],
  );

  const shuffle = useCallback(async () => {
    if (!userId || shuffling) return;
    setShuffling(true);
    setError(null);
    try {
      const activeChip = selectedChipRef.current;
      const skipped = outfit;
      if (skipped?.recommendationId && skipped.outfitId) {
        void sendOutfitFeedback({
          recommendationId: skipped.recommendationId,
          outfitId: skipped.outfitId,
          action: 'dislike',
          userId,
          reason: { code: 'shuffled', note: 'User shuffled daily outfit' },
        }).catch(() => undefined);
      }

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
        await saveCachedDailyOutfit(userId, built);
        setOutfit(built);
        setStatus('ready');
        void syncDailyFlags(userId);
        return;
      }

      const rows = garments.length ? garments : await fetchClosetGarments(userId);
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
        });
      }

      const fresh = rec.recommendations ?? [];
      if (!fresh.length) {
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
        const same = existing && piecesKey(existing.pieces) === piecesKey(shown.pieces);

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

  return {
    status,
    outfit,
    yesterdayOutfit,
    garments,
    garmentById,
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
    shuffling,
    feedbackBusy,
    error,
    refresh: load,
    selectOccasion,
    shuffle,
    replacePiece,
    replaceOutfit,
    wearToday,
    toggleSave,
  };
}
