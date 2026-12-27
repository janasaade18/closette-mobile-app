import { Alert } from 'react-native';

import type { ClosetteUserProfile } from '@/features/auth/types';
import { clearDailyOutfitsWithItem } from '@/features/daily/dailyStore';
import { supabase } from '@/lib/supabase';

import { trashItems } from './services/closetApi';
import { refreshAfterTrashChange, trashErrorMessage } from './trash';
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

export function normalDeleteMessage(): string {
  return 'You can restore it for 10 days.';
}

export function deleteItemMessage(
  _garment: ClosetGarment,
  usage?: Partial<GarmentOutfitUsage> | null,
): string {
  const saved = positive(usage?.saved_count);
  const planned = positive(usage?.planned_count);
  const parts: string[] = [];
  if (saved) parts.push(plural(saved, 'saved outfit'));
  if (planned) parts.push(plural(planned, 'planned day'));
  if (!parts.length) return normalDeleteMessage();
  return `${normalDeleteMessage()} ${parts.join(' and ')} will be hidden until you restore it.`;
}

async function loadDeleteMessage(garment: ClosetGarment): Promise<string> {
  try {
    const { data, error } = await supabase.rpc('garment_outfit_usage', { p_garment: garment.id });
    if (error) throw error;
    const usage: unknown = Array.isArray(data) ? data[0] : data;
    if (!usage || typeof usage !== 'object') return normalDeleteMessage();
    return deleteItemMessage(garment, usage as Partial<GarmentOutfitUsage>);
  } catch {
    return normalDeleteMessage();
  }
}

function askToDelete(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      'Move to Trash?',
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Move to Trash', style: 'destructive', onPress: () => resolve(true) },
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
      await trashItems([garment.id]);
    } catch (err) {
      Alert.alert('Could not move to Trash', trashErrorMessage(err));
      return false;
    }

    options.onDeleted?.();

    // The item is already in Trash, so one failed refresh must not stop the others.
    await refreshAfterTrashChange(userId, options.profile, [
      () => clearDailyOutfitsWithItem(userId, garment.id),
    ]);
    return true;
  } finally {
    activeDeletes.delete(activeKey);
  }
}
