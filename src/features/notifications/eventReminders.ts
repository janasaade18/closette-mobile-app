import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { addDays, localDateKey } from '@/features/calendar/dates';
import { fetchReminderDays } from '@/features/calendar/services/eventsApi';

import {
  EVENT_REMINDER_DAYS,
  EVENT_REMINDER_PREFIX,
  planEventReminders,
  type EventReminder,
} from './eventReminderPlan';
import { inTurn, signOutCount } from './reminderQueue';
import { REMINDERS_CHANNEL_ID, ensureRemindersChannel, hasNotificationPermission } from './reminders';

export type EventReminderProfile = { event_reminders_enabled?: boolean | null };

let started = 0;
let newest = 0;

/**
 * Makes the phone's event reminders match the calendar. Loads first, so being
 * offline keeps the reminders that are already there. When two of these
 * overlap, the one that started last wins. Never asks for permission and never
 * touches the morning reminder.
 */
export async function syncEventReminders(
  userId: string,
  profile: EventReminderProfile | null | undefined,
): Promise<void> {
  if (Platform.OS === 'web' || !profile) return;
  started += 1;
  const sync = started;
  const signOutsBefore = signOutCount();
  const outdated = () => sync < newest || signOutCount() !== signOutsBefore;

  try {
    let wanted: EventReminder[] = [];
    if (profile.event_reminders_enabled !== false) {
      if (!(await hasNotificationPermission())) return;
      const today = localDateKey();
      const { events, outfitDays } = await fetchReminderDays(
        userId,
        today,
        addDays(today, EVENT_REMINDER_DAYS),
      );
      wanted = planEventReminders(events, outfitDays, new Date());
    }
    if (outdated()) return;
    newest = sync;
    await inTurn(() => replaceEventReminders(wanted, outdated));
  } catch (error) {
    console.warn('Could not update event reminders', error);
  }
}

async function replaceEventReminders(wanted: EventReminder[], outdated: () => boolean) {
  if (outdated()) return;
  const channelReady = await ensureRemindersChannel();
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const { identifier } of scheduled) {
    if (identifier.startsWith(EVENT_REMINDER_PREFIX)) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    }
  }
  for (const reminder of wanted) {
    // The newer one is next in line and starts by clearing these.
    if (outdated()) return;
    await Notifications.scheduleNotificationAsync({
      identifier: reminder.identifier,
      content: {
        title: 'Closette',
        body: reminder.body,
        data: { route: '/calendar', date: reminder.day },
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: reminder.at,
        ...(Platform.OS === 'android' && channelReady ? { channelId: REMINDERS_CHANNEL_ID } : {}),
      },
    });
  }
}
