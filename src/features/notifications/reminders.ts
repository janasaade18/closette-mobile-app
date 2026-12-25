import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Alert, Linking, Platform } from 'react-native';

import { inTurn, noteSignOut } from './reminderQueue';

export const REMINDERS_CHANNEL_ID = 'reminders';
export const MORNING_OUTFIT_IDENTIFIER = 'morning-outfit';
export const DEFAULT_MORNING_REMINDER_TIME = '08:00';

export const MORNING_REMINDER_PRESETS = [
  '07:00',
  '07:30',
  '08:00',
  '08:30',
  '09:00',
] as const;

export type ReminderProfile = {
  morning_reminder_enabled?: boolean | null;
  morning_reminder_time?: string | null;
};

const MORNING_OUTFIT_BODY = 'Good morning ☀️ Your outfit for today is ready';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export function parseReminderTime(time: string | null | undefined): {
  hour: number;
  minute: number;
} {
  const raw = (time ?? DEFAULT_MORNING_REMINDER_TIME).trim();
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(raw);
  if (!match) {
    return { hour: 8, minute: 0 };
  }
  return {
    hour: Number(match[1]),
    minute: Number(match[2]),
  };
}

export function formatReminderTime(time: string | null | undefined): string {
  const { hour, minute } = parseReminderTime(time);
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const paddedMinute = String(minute).padStart(2, '0');
  return `${hour12}:${paddedMinute} ${period}`;
}

export function to24HourTime(
  hour12: number,
  minute: number,
  period: 'AM' | 'PM',
): string {
  const clampedHour12 = Math.min(12, Math.max(1, Math.floor(hour12)));
  const clampedMinute = Math.min(59, Math.max(0, Math.floor(minute)));
  let hour24 = clampedHour12 % 12;
  if (period === 'PM') {
    hour24 += 12;
  }
  return `${String(hour24).padStart(2, '0')}:${String(clampedMinute).padStart(2, '0')}`;
}

export async function ensureRemindersChannel(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  try {
    await Notifications.setNotificationChannelAsync(REMINDERS_CHANNEL_ID, {
      name: 'Reminders',
      importance: AndroidImportance.DEFAULT,
    });
    return true;
  } catch (error) {
    // Expo Go on some Android builds can reject setNotificationChannelAsync;
    // fall back to the default channel so local scheduling still works.
    console.warn('Could not configure Android reminders channel', error);
    return false;
  }
}

export async function hasNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }
  try {
    const permissions = await Notifications.getPermissionsAsync();
    return permissions.status === 'granted';
  } catch {
    return false;
  }
}

function showOpenSettingsAlert() {
  Alert.alert(
    'Turn on notifications in Settings',
    'Enable notifications for Closette in your device settings to receive daily outfit reminders.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Open Settings',
        onPress: () => {
          void Linking.openSettings();
        },
      },
    ],
  );
}

/**
 * Ask for notification permission only when the user explicitly turns a reminder on.
 * Never call this on app launch or sign-in.
 */
export async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }

  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.status === 'granted') {
      await ensureRemindersChannel();
      return true;
    }

    if (current.canAskAgain !== false) {
      const requested = await Notifications.requestPermissionsAsync();
      if (requested.status === 'granted') {
        await ensureRemindersChannel();
        return true;
      }
    }

    showOpenSettingsAlert();
    return false;
  } catch (error) {
    console.warn('Notification permission check failed', error);
    showOpenSettingsAlert();
    return false;
  }
}

/**
 * Idempotently syncs local reminders to match the user's profile preferences.
 * Cancels by fixed identifier before rescheduling so it is safe to call repeatedly
 * and never creates duplicates. Does not prompt for permission.
 */
export async function syncReminders(
  profile: ReminderProfile | null | undefined,
): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  try {
    await Notifications.cancelScheduledNotificationAsync(
      MORNING_OUTFIT_IDENTIFIER,
    ).catch(() => undefined);

    if (!profile || profile.morning_reminder_enabled === false) {
      return;
    }

    const granted = await hasNotificationPermission();
    if (!granted) {
      return;
    }

    const channelReady = await ensureRemindersChannel();

    const { hour, minute } = parseReminderTime(profile.morning_reminder_time);

    await Notifications.scheduleNotificationAsync({
      identifier: MORNING_OUTFIT_IDENTIFIER,
      content: {
        title: 'Closette',
        body: MORNING_OUTFIT_BODY,
        data: { route: '/home' },
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        ...(Platform.OS === 'android' && channelReady
          ? { channelId: REMINDERS_CHANNEL_ID }
          : {}),
      },
    });
  } catch (error) {
    console.warn('Failed to sync reminders', error);
  }
}

/** Cancel all scheduled local notifications (used on sign-out). */
export async function cancelAllReminders(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }
  noteSignOut();
  try {
    await inTurn(() => Notifications.cancelAllScheduledNotificationsAsync());
  } catch (error) {
    console.warn('Failed to cancel reminders', error);
  }
}
