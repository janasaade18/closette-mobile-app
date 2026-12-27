import { Alert } from 'react-native';

import type { ClosetteUserProfile } from '@/features/auth/types';
import { authErrorMessage, fetchUserProfile } from '@/features/auth/userProfile';
import { refreshLoadedCalendars, reloadSavedOutfits } from '@/features/calendar/outfitRefresh';
import { clearDailyOutfitsWithItem } from '@/features/daily/dailyStore';
import { syncEventReminders } from '@/features/notifications/eventReminders';
import { supabase } from '@/lib/supabase';

import { deleteClosetGarment, garmentDisplayName } from './services/closetApi';
import type { ClosetGarment } from './types';

export type GarmentOutfitUsage = {
  saved_count: number;
  planned_count: number;
  worn_count: number;
};

type DeleteOptions = {
  profile?: ClosetteUserProfile | null;
  /** Called when the user confirms, before the item is deleted. */
  onConfirmed?: () => void;
  /** Called as soon as the server has deleted the item. */
  onDeleted?: () => void;
};

const activeDeletes = new Set<string>();

function positive(value: unknown): number {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function plural(n: number, singular: string): string {
  return `${n} ${singular}${n === 1 ? '' : 's'}`;
}

export function normalDeleteMessage(garment: ClosetGarment): string {
  return `${garmentDisplayName(garment)} will be deleted from your wardrobe.`;
}

export function deleteItemMessage(
  garment: ClosetGarment,
  usage?: Partial<GarmentOutfitUsage> | null,
): string {
  const saved = positive(usage?.saved_count);
  const planned = positive(usage?.planned_count);
  const worn = positive(usage?.worn_count);
  if (!saved && !planned && !worn) return normalDeleteMessage(garment);

  const parts: string[] = [];
  if (saved) parts.push(plural(saved, 'saved outfit'));
  if (planned) parts.push(plural(planned, 'planned day'));

  const sentences: string[] = [];
  if (parts.length) {
    sentences.push(
      saved + planned === 1
        ? `${parts[0]} uses this item. It will be removed too.`
        : `${parts.join(' and ')} use this item. They will be removed too.`,
    );
  } else {
    sentences.push(normalDeleteMessage(garment));
  }
  if (worn) {
    sentences.push(`It will also be taken out of ${plural(worn, 'worn day')}.`);
  }
  return sentences.join(' ');
}

async function loadDeleteMessage(garment: ClosetGarment): Promise<string> {
  try {
    const { data, error } = await supabase.rpc('garment_outfit_usage', { p_garment: garment.id });
    if (error) throw error;
    const usage: unknown = Array.isArray(data) ? data[0] : data;
    if (!usage || typeof usage !== 'object') return normalDeleteMessage(garment);
    return deleteItemMessage(garment, usage as Partial<GarmentOutfitUsage>);
  } catch {
    return normalDeleteMessage(garment);
  }
}

function askToDelete(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Remove from closet?',
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Delete', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** The one delete flow for closet items, used by My Closet and today's outfit. */
export async function confirmAndDeleteItem(
  garment: ClosetGarment,
  user: { id: string },
  options: DeleteOptions = {},
): Promise<boolean> {
  const userId = user.id;
  const activeKey = `${userId}:${garment.id}`;
  if (activeDeletes.has(activeKey)) return false;
  activeDeletes.add(activeKey);

  try {
    const message = await loadDeleteMessage(garment);
    if (!(await askToDelete(message))) return false;
    options.onConfirmed?.();

    try {
      await deleteClosetGarment(garment.id, userId);
    } catch (err) {
      Alert.alert('Could not delete', authErrorMessage(err));
      return false;
    }

    options.onDeleted?.();

    // The item is already deleted, so one failed refresh must not stop the others.
    const syncReminders = async () => {
      const profile = options.profile ?? (await fetchUserProfile(userId));
      await syncEventReminders(userId, profile);
    };
    const results = await Promise.allSettled([
      Promise.resolve().then(() => clearDailyOutfitsWithItem(userId, garment.id)),
      Promise.resolve().then(() => reloadSavedOutfits(userId)),
      Promise.resolve().then(() => refreshLoadedCalendars(userId)),
      Promise.resolve().then(syncReminders),
    ]);
    for (const result of results) {
      if (result.status === 'rejected') {
        console.warn('Could not refresh outfits after deleting an item', result.reason);
      }
    }
    return true;
  } finally {
    activeDeletes.delete(activeKey);
  }
}
