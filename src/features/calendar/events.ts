import type { DayKey } from './dates';
import type { CalendarEvent } from './types';

export const MAX_EVENT_TITLE = 60;

/** One line, without stray spaces, and never longer than the database allows. */
export function cleanEventTitle(title: string): string {
  return Array.from(title.replace(/\s+/g, ' ').trim()).slice(0, MAX_EVENT_TITLE).join('').trim();
}

/** By day, and in the order they were added within a day. */
export function sortEvents(events: readonly CalendarEvent[]): CalendarEvent[] {
  return [...events].sort(
    (a, b) =>
      a.day.localeCompare(b.day) ||
      a.createdAt.localeCompare(b.createdAt) ||
      a.id.localeCompare(b.id),
  );
}

export function eventsByDay(events: readonly CalendarEvent[]): Map<DayKey, CalendarEvent[]> {
  const days = new Map<DayKey, CalendarEvent[]>();
  for (const event of sortEvents(events)) {
    const list = days.get(event.day);
    if (list) list.push(event);
    else days.set(event.day, [event]);
  }
  return days;
}
