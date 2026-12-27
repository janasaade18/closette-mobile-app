import { piecesKey } from '@/features/calendar/outfits';
import { fetchDay, isOutfitSaved } from '@/features/calendar/services/outfitsApi';

import { loadCachedDailyOutfit, localDateKey, saveCachedDailyOutfit } from './dailyStore';
import type { DailyOutfitData } from './types';

/** The outfit already recorded as worn today, for a phone with no local copy. */
export async function restoreWornToday(userId: string): Promise<DailyOutfitData | null> {
  const today = localDateKey();
  const day = await fetchDay(userId, today);
  if (day?.status !== 'worn' || day.pieces.length === 0) return null;
  return {
    dateKey: today,
    recommendationId: day.recommendationId ?? '',
    outfitId: day.outfitId ?? '',
    pieces: day.pieces,
    reason: 'What you’re wearing today.',
    reasons: [],
    score: null,
    occasion: day.occasion ?? 'casual',
    worn: true,
    saved: await isOutfitSaved(userId, day.pieces).catch(() => false),
  };
}

/**
 * Makes "Wearing today" and the bookmark on today's outfit match the account.
 * Runs in the background, so failing (offline) just leaves them as they are.
 */
export async function syncDailyFlags(userId: string): Promise<void> {
  try {
    const before = await loadCachedDailyOutfit(userId);
    if (!before) return;
    const key = piecesKey(before.pieces);
    const [day, saved] = await Promise.all([
      fetchDay(userId, before.dateKey),
      isOutfitSaved(userId, before.pieces),
    ]);
    const wornKey = before.wornPiecesKey ?? key;
    const worn = day?.status === 'worn' && piecesKey(day.pieces) === wornKey;

    // The outfit may have been shuffled or swapped while we were asking.
    const current = await loadCachedDailyOutfit(userId);
    if (!current || piecesKey(current.pieces) !== key) return;
    if (Boolean(current.worn) === worn && Boolean(current.saved) === saved) return;
    await saveCachedDailyOutfit(userId, { ...current, worn, saved });
  } catch {
    // Offline: keep what the phone has.
  }
}
