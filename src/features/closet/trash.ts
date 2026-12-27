import { Alert } from 'react-native';

import type { ClosetteUserProfile } from '@/features/auth/types';
import { authErrorMessage, fetchUserProfile } from '@/features/auth/userProfile';
import {
  refreshLoadedCalendars,
  reloadCloset,
  reloadSavedOutfits,
} from '@/features/calendar/outfitRefresh';
import { allowRestoredGarments } from '@/features/daily/dailyStore';
import { syncEventReminders } from '@/features/notifications/eventReminders';

import { deleteItemsPermanently, restoreItems } from './services/closetApi';

const DAY_MS = 24 * 60 * 60 * 1000;
const TRASH_DAYS = 10;

/** Whole days before the piece is removed for good. 0 on its last day. */
export function daysLeft(trashedAt: string | Date, now: Date = new Date()): number {
  const start = new Date(trashedAt).getTime();
  const elapsed = Math.max(0, now.getTime() - start);
  const expires = new Date(start + TRASH_DAYS * DAY_MS);
  const left = TRASH_DAYS - Math.floor(elapsed / DAY_MS);
  const expiresToday =
    now.getFullYear() === expires.getFullYear() &&
    now.getMonth() === expires.getMonth() &&
    now.getDate() === expires.getDate();
  return left <= 0 || expiresToday ? 0 : left;
}

export function daysLeftText(trashedAt: string | Date, now: Date = new Date()): string {
  const left = daysLeft(trashedAt, now);
  if (left === 0) return 'Last day';
  return left === 1 ? '1 day left' : `${left} days left`;
}

/** "Deleted 4 days ago", by calendar day. */
export function deletedText(trashedAt: string | Date, now: Date = new Date()): string {
  const start = new Date(trashedAt);
  const days = Math.round(
    (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) -
      Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) /
      DAY_MS,
  );
  if (days <= 0) return 'Deleted today';
  return days === 1 ? 'Deleted yesterday' : `Deleted ${days} days ago`;
}

export function trashErrorMessage(error: unknown): string {
  const message =
    error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
      ? error.message
      : '';
  if (/failed to send a request to the edge function/i.test(message)) {
    return "Can't reach Closette. Check your connection.";
  }
  return authErrorMessage(error);
}

export async function refreshAfterTrashChange(
  userId: string,
  profile?: ClosetteUserProfile | null,
  extra: (() => Promise<void>)[] = [],
): Promise<void> {
  const tasks = [
    ...extra,
    () => reloadCloset(userId),
    () => reloadSavedOutfits(userId),
    () => refreshLoadedCalendars(userId),
    async () => {
      const current = profile ?? (await fetchUserProfile(userId));
      await syncEventReminders(userId, current);
    },
  ];
  const results = await Promise.allSettled(tasks.map((task) => Promise.resolve().then(task)));
  for (const result of results) {
    if (result.status === 'rejected') {
      console.warn('Could not refresh after changing Trash', result.reason);
    }
  }
}

export async function restoreTrashedItem(
  userId: string,
  id: string,
  profile?: ClosetteUserProfile | null,
): Promise<boolean> {
  try {
    await restoreItems([id]);
  } catch (error) {
    Alert.alert('Could not restore', trashErrorMessage(error));
    return false;
  }
  allowRestoredGarments(userId, [id]);
  await refreshAfterTrashChange(userId, profile);
  return true;
}

function confirmPermanent(all: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      all ? 'Empty Trash?' : 'Delete permanently?',
      "This can't be undone.",
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        {
          text: all ? 'Empty Trash' : 'Delete permanently',
          style: 'destructive',
          onPress: () => resolve(true),
        },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

function countOf(value: unknown): number {
  if (Array.isArray(value)) return value.length;
  if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  if (value && typeof value === 'object') return Object.keys(value).length;
  if (typeof value === 'string' && value.trim()) return 1;
  return 0;
}

function errorDetails(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return typeof value === 'string' && value.trim() ? [value] : [];
  }
  const details: string[] = [];
  for (const entry of value) {
    let text: unknown = entry;
    if (entry && typeof entry === 'object') {
      const record = entry as Record<string, unknown>;
      text = record.message ?? record.error ?? record.reason;
    }
    if (typeof text === 'string' && text.trim() && !details.includes(text)) {
      details.push(text);
    }
  }
  return details;
}

export function permanentDeleteWarning(result: { refused?: unknown; errors?: unknown }): string | null {
  const refused = countOf(result.refused);
  const errors = countOf(result.errors);
  const messages: string[] = [];
  if (refused) {
    messages.push(
      refused === 1
        ? "1 item couldn't be deleted permanently."
        : `${refused} items couldn't be deleted permanently.`,
    );
  }
  if (errors) {
    const details = errorDetails(result.errors);
    messages.push(
      details.length
        ? details.join('\n')
        : errors === 1
          ? 'There was an error deleting 1 item. Try again.'
          : `There were errors deleting ${errors} items. Try again.`,
    );
  }
  return messages.length ? messages.join('\n') : null;
}

export async function confirmPermanentDelete(
  userId: string,
  target: string[] | 'all',
  options: {
    profile?: ClosetteUserProfile | null;
    onConfirmed?: () => void;
    onDeleted?: () => void;
  } = {},
): Promise<boolean> {
  if (!(await confirmPermanent(target === 'all'))) return false;
  options.onConfirmed?.();

  let result;
  try {
    result = await deleteItemsPermanently(target);
  } catch (error) {
    Alert.alert('Could not delete', trashErrorMessage(error));
    return false;
  }

  options.onDeleted?.();
  const warning = permanentDeleteWarning(result);
  if (warning) Alert.alert('Could not finish deleting', warning);
  await refreshAfterTrashChange(userId, options.profile);
  return true;
}
