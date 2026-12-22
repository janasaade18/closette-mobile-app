import { Alert } from 'react-native';

import { syncDailyFlags } from '@/features/daily/dailySync';
import { sendOutfitFeedback } from '@/features/muse/services/museApi';

import { dayTitle, localDateKey, type DayKey } from './dates';
import { piecesKey, statusForDay } from './outfits';
import { fetchDay, putOutfitOnDay } from './services/outfitsApi';
import type { OutfitDay, OutfitInput } from './types';

export function confirmReplace(existing: OutfitDay): Promise<boolean> {
  const verb = existing.status === 'worn' ? 'wore' : 'planned';
  return new Promise((resolve) => {
    Alert.alert(
      'Replace this outfit?',
      `You already ${verb} an outfit for ${dayTitle(existing.day)}.`,
      [
        { text: 'Keep it', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Replace', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** Tells Muse, without making the user wait or fail when Muse is down. */
export function tellMuse(userId: string, outfit: OutfitInput, action: 'worn' | 'save') {
  if (!outfit.recommendationId || !outfit.outfitId) return;
  void sendOutfitFeedback({
    recommendationId: outfit.recommendationId,
    outfitId: outfit.outfitId,
    action,
    userId,
  }).catch(() => undefined);
}

/**
 * Puts an outfit on a day after checking what is there now, which may have
 * changed on another phone. Returns null when the user keeps the old outfit.
 */
export async function placeOutfit(
  userId: string,
  day: DayKey,
  outfit: OutfitInput,
): Promise<OutfitDay | null> {
  const existing = await fetchDay(userId, day);
  if (existing) {
    if (piecesKey(existing.pieces) === piecesKey(outfit.pieces)) return existing;
    if (!(await confirmReplace(existing))) return null;
  }
  const today = localDateKey();
  const placed = await putOutfitOnDay(userId, day, statusForDay(day, today, existing), outfit);
  if (placed.status === 'worn') tellMuse(userId, outfit, 'worn');
  if (day === today) void syncDailyFlags(userId);
  return placed;
}
