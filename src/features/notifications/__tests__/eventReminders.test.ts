/// <reference types="jest" />

import { addDays, localDateKey } from '@/features/calendar/dates';
import { fetchReminderDays } from '@/features/calendar/services/eventsApi';

import { syncEventReminders } from '../eventReminders';
import { cancelAllReminders } from '../reminders';
import { reminderTarget } from '../reminderTarget';

type Scheduled = { identifier: string; content: { body: string; data: unknown }; trigger: unknown };

const mockPhone = {
  scheduled: new Map<string, Scheduled>(),
  permission: 'granted',
  log: [] as string[],
};

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date', DAILY: 'daily' },
  setNotificationHandler: () => undefined,
  getPermissionsAsync: async () => ({ status: mockPhone.permission }),
  getAllScheduledNotificationsAsync: async () => [...mockPhone.scheduled.values()],
  cancelScheduledNotificationAsync: async (id: string) => {
    mockPhone.log.push(`cancel ${id}`);
    mockPhone.scheduled.delete(id);
  },
  cancelAllScheduledNotificationsAsync: async () => mockPhone.scheduled.clear(),
  scheduleNotificationAsync: async (request: Scheduled) => {
    // Slow, like a phone, so overlapping syncs really overlap.
    await new Promise((resolve) => setTimeout(resolve, 2));
    mockPhone.log.push(`schedule ${request.identifier}`);
    mockPhone.scheduled.set(request.identifier, request);
  },
}));
jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, Alert: {}, Linking: {} }));
jest.mock('@/features/calendar/services/eventsApi', () => ({ fetchReminderDays: jest.fn() }));

const load = fetchReminderDays as jest.Mock;
const on = { event_reminders_enabled: true };
const today = localDateKey();
const day = (offset: number) => addDays(today, offset);
const answer = (events: [number, string][], outfits: number[] = []) => ({
  events: events.map(([offset, title], index) => ({
    id: `${index}`,
    day: day(offset),
    title,
    important: true,
    createdAt: `${index}`,
  })),
  outfitDays: new Set(outfits.map(day)),
});
const bodies = () =>
  [...mockPhone.scheduled.values()]
    .filter((request) => request.identifier.startsWith('event-reminder:'))
    .map((request) => request.content.body);
const later = <T,>(value: T, ms: number) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

describe('syncEventReminders', () => {
  beforeEach(() => {
    load.mockReset();
    mockPhone.permission = 'granted';
    mockPhone.log = [];
    mockPhone.scheduled.clear();
    mockPhone.scheduled.set('morning-outfit', {
      identifier: 'morning-outfit',
      content: { body: 'Good morning', data: {} },
      trigger: {},
    });
  });

  it('schedules, and follows a rename, a move and a delete', async () => {
    load.mockResolvedValueOnce(answer([[3, 'Wedding'], [5, 'Exam']]));
    await syncEventReminders('u', on);
    expect(bodies()).toEqual(['Tomorrow: Wedding. Plan your outfit', 'Tomorrow: Exam. Plan your outfit']);
    expect(mockPhone.scheduled.get(`event-reminder:${day(3)}`)!.content.data).toEqual({
      route: '/calendar',
      date: day(3),
    });

    load.mockResolvedValueOnce(answer([[4, 'Maya’s wedding']], [4]));
    await syncEventReminders('u', on);
    expect(bodies()).toEqual(['Tomorrow: Maya’s wedding. Your outfit is planned']);

    load.mockResolvedValueOnce(answer([]));
    await syncEventReminders('u', on);
    expect(bodies()).toEqual([]);
  });

  it('never touches the morning reminder', async () => {
    load.mockResolvedValue(answer([[3, 'Wedding']]));
    await syncEventReminders('u', on);
    await syncEventReminders('u', { event_reminders_enabled: false });
    expect([...mockPhone.scheduled.keys()]).toEqual(['morning-outfit']);
    expect(mockPhone.log.some((line) => line.includes('morning-outfit'))).toBe(false);
  });

  it('keeps what is there when loading fails', async () => {
    load.mockResolvedValueOnce(answer([[3, 'Wedding']]));
    await syncEventReminders('u', on);
    mockPhone.log = [];
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    load.mockRejectedValueOnce(new Error('offline'));
    await syncEventReminders('u', on);
    warn.mockRestore();
    expect(bodies().length).toBe(1);
    expect(mockPhone.log).toEqual([]);
  });

  it('lets the latest of two overlapping syncs win, whichever loads first', async () => {
    for (const [slow, quick] of [[20, 1], [1, 6], [1, 1]] as const) {
      load.mockReturnValueOnce(later(answer([[3, 'Old'], [4, 'Old'], [5, 'Old']]), slow));
      load.mockReturnValueOnce(later(answer([[4, 'New']]), quick));
      await Promise.all([syncEventReminders('u', on), syncEventReminders('u', on)]);
      expect(bodies()).toEqual(['Tomorrow: New. Plan your outfit']);
    }
  });

  it('still uses the first sync when the second one fails to load', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    load.mockReturnValueOnce(later(answer([[3, 'Wedding']]), 10));
    load.mockRejectedValueOnce(new Error('offline'));
    await Promise.all([syncEventReminders('u', on), syncEventReminders('u', on)]);
    warn.mockRestore();
    expect(bodies()).toEqual(['Tomorrow: Wedding. Plan your outfit']);
  });

  it('schedules nothing after a sign-out, at any moment of a sync', async () => {
    for (const wait of [0, 3, 8, 12]) {
      load.mockReturnValueOnce(later(answer([[3, 'A'], [4, 'B'], [5, 'C']]), 5));
      const sync = syncEventReminders('u', on);
      await later(null, wait);
      await cancelAllReminders();
      await sync;
      expect(mockPhone.scheduled.size).toBe(0);
    }
  });

  it('does nothing without permission or a profile', async () => {
    mockPhone.permission = 'denied';
    await syncEventReminders('u', on);
    await syncEventReminders('u', null);
    expect(load).not.toHaveBeenCalled();
    expect(mockPhone.log).toEqual([]);
  });
});

describe('reminderTarget', () => {
  const opens = { pathname: '/calendar', params: { date: '2026-12-25' } };

  it('opens the event’s day, also when Android drops or flattens the data', () => {
    const id = 'event-reminder:2026-12-25';
    const data = { route: '/calendar', date: '2026-12-25' };
    expect(reminderTarget(id, data)).toEqual(opens);
    expect(reminderTarget(id, JSON.stringify(data))).toEqual(opens);
    expect(reminderTarget(id, { route: '/calendar' })).toEqual(opens);
    expect(reminderTarget(id, null)).toEqual(opens);
    expect(reminderTarget(id, 'not json')).toEqual(opens);
  });

  it('still opens Home for the morning reminder, and nothing for the rest', () => {
    expect(reminderTarget('morning-outfit', { route: '/home' })).toBe('/home');
    expect(reminderTarget('morning-outfit', null)).toBe('/home');
    expect(reminderTarget('something-else', null)).toBeNull();
    expect(reminderTarget('something-else', { route: 'https://x' })).toBeNull();
  });
});
