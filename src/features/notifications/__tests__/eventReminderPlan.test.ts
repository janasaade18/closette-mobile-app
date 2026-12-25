/// <reference types="jest" />

import { addDays, localDateKey } from '@/features/calendar/dates';
import type { CalendarEvent } from '@/features/calendar/types';

import { dayFromIdentifier, planEventReminders } from '../eventReminderPlan';

let added = 0;
const event = (day: string, title: string, important = true): CalendarEvent => {
  added += 1;
  return { id: `e${added}`, day, title, important, createdAt: `2026-12-01T10:00:${String(added).padStart(2, '0')}Z` };
};
const none = new Set<string>();
const noon = new Date(2026, 11, 20, 12);

/** "2026-12-24 19:00", in the phone's time zone. */
const local = (date: Date) =>
  `${localDateKey(date)} ${date.toTimeString().slice(0, 5)}`;

describe('planEventReminders', () => {
  it('reminds at 19:00 the evening before', () => {
    const [reminder, ...rest] = planEventReminders([event('2026-12-25', 'Maya’s wedding')], none, noon);
    expect(rest).toEqual([]);
    expect(reminder!.identifier).toBe('event-reminder:2026-12-25');
    expect(reminder!.day).toBe('2026-12-25');
    expect(reminder!.body).toBe('Tomorrow: Maya’s wedding. Plan your outfit');
    expect(local(reminder!.at)).toBe('2026-12-24 19:00');
  });

  it('says when an outfit is planned that day', () => {
    const events = [event('2026-12-25', 'Maya’s wedding')];
    expect(planEventReminders(events, new Set(['2026-12-25']), noon)[0]!.body).toBe(
      'Tomorrow: Maya’s wedding. Your outfit is planned',
    );
    expect(planEventReminders(events, new Set(['2026-12-24']), noon)[0]!.body).toBe(
      'Tomorrow: Maya’s wedding. Plan your outfit',
    );
  });

  it('gives one reminder for several events, naming the one added first', () => {
    const first = event('2026-12-25', 'Maya’s wedding');
    const second = event('2026-12-25', 'Dinner');
    const third = event('2026-12-25', 'Party');
    const bodies = (events: CalendarEvent[]) =>
      planEventReminders(events, none, noon).map((reminder) => reminder.body);
    expect(bodies([second, first])).toEqual(['Tomorrow: Maya’s wedding and 1 more. Plan your outfit']);
    expect(bodies([third, second, first])).toEqual([
      'Tomorrow: Maya’s wedding and 2 more. Plan your outfit',
    ]);
  });

  it('ignores events that are not important, also when counting', () => {
    const events = [event('2026-12-25', 'Dentist', false), event('2026-12-25', 'Maya’s wedding')];
    expect(planEventReminders(events, none, noon)[0]!.body).toBe(
      'Tomorrow: Maya’s wedding. Plan your outfit',
    );
    expect(planEventReminders([events[0]!], none, noon)).toEqual([]);
  });

  it('skips a reminder whose time has passed', () => {
    const events = [event('2026-12-21', 'Exam')];
    expect(planEventReminders(events, none, new Date(2026, 11, 20, 18, 59)).length).toBe(1);
    expect(planEventReminders(events, none, new Date(2026, 11, 20, 19, 0))).toEqual([]);
    expect(planEventReminders(events, none, new Date(2026, 11, 20, 20, 0))).toEqual([]);
    expect(planEventReminders([event('2026-12-20', 'Today')], none, new Date(2026, 11, 20, 8))).toEqual([]);
  });

  it('looks 30 days ahead', () => {
    const events = [event('2027-01-19', 'Day 30'), event('2027-01-20', 'Day 31')];
    expect(planEventReminders(events, none, noon).map((reminder) => reminder.day)).toEqual([
      '2027-01-19',
    ]);
  });

  it('crosses month and year ends', () => {
    const at = (day: string, now: Date) =>
      local(planEventReminders([event(day, 'Event')], none, now)[0]!.at);
    expect(at('2027-01-01', noon)).toBe('2026-12-31 19:00');
    expect(at('2027-03-01', new Date(2027, 1, 20))).toBe('2027-02-28 19:00');
    expect(at('2028-03-01', new Date(2028, 1, 20))).toBe('2028-02-29 19:00');
  });

  // Lebanon changes its clocks at midnight, so run this with TZ=Asia/Beirut too.
  it('stays at 19:00 around every clock change', () => {
    for (let day = '2027-01-01'; day < '2028-01-01'; day = addDays(day, 1)) {
      const now = new Date(2027, Number(day.slice(5, 7)) - 1, Number(day.slice(8)) - 3, 9);
      const [reminder] = planEventReminders([event(day, 'Event')], none, now);
      expect(`${day} ${local(reminder!.at)}`).toBe(`${day} ${addDays(day, -1)} 19:00`);
    }
  });
});

describe('dayFromIdentifier', () => {
  it('reads the day, and nothing from other reminders', () => {
    expect(dayFromIdentifier('event-reminder:2026-12-25')).toBe('2026-12-25');
    expect(dayFromIdentifier('event-reminder:2026-02-30')).toBeNull();
    expect(dayFromIdentifier('morning-outfit')).toBeNull();
  });
});
