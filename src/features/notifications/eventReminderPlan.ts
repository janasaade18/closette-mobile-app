import { addDays, dayToDate, isDayKey, localDateKey, type DayKey } from '@/features/calendar/dates';
import { sortEvents } from '@/features/calendar/events';
import type { CalendarEvent } from '@/features/calendar/types';

export const EVENT_REMINDER_PREFIX = 'event-reminder:';
export const EVENT_REMINDER_DAYS = 30;
const REMINDER_HOUR = 19;

export type EventReminder = {
  identifier: string;
  body: string;
  /** The event's day, not the evening the reminder arrives. */
  day: DayKey;
  at: Date;
};

/** The evening before, in the phone's own time zone. */
function reminderTime(day: DayKey): Date {
  const at = dayToDate(addDays(day, -1));
  at.setHours(REMINDER_HOUR, 0, 0, 0);
  return at;
}

/** One reminder for each day with important events, for times still to come. */
export function planEventReminders(
  events: readonly CalendarEvent[],
  outfitDays: ReadonlySet<DayKey>,
  now: Date,
): EventReminder[] {
  const last = addDays(localDateKey(now), EVENT_REMINDER_DAYS);
  const byDay = new Map<DayKey, CalendarEvent[]>();
  for (const event of sortEvents(events)) {
    if (!event.important || event.day > last || reminderTime(event.day) <= now) continue;
    byDay.set(event.day, [...(byDay.get(event.day) ?? []), event]);
  }
  return [...byDay].map(([day, [first, ...others]]) => ({
    identifier: `${EVENT_REMINDER_PREFIX}${day}`,
    body: `Tomorrow: ${first!.title}${others.length ? ` and ${others.length} more` : ''}. ${
      outfitDays.has(day) ? 'Your outfit is planned' : 'Plan your outfit'
    }`,
    day,
    at: reminderTime(day),
  }));
}

/** The event's day from a reminder's identifier, for phones that drop its data. */
export function dayFromIdentifier(identifier: string): DayKey | null {
  if (!identifier.startsWith(EVENT_REMINDER_PREFIX)) return null;
  const day = identifier.slice(EVENT_REMINDER_PREFIX.length);
  return isDayKey(day) ? day : null;
}
