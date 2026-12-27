/// <reference types="jest" />

type Row = Record<string, unknown>;

const mockDb: Record<string, Row[]> = {};
const mockQueries: { table: string; filters: [string, string, unknown][] }[] = [];
const mockRpc = jest.fn();
const mockInvoke = jest.fn();
const mockAlert = jest.fn();
const mockUpsert = jest.fn();
const mockStorage = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStorage.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockStorage.delete(key);
    }),
  },
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (...args: unknown[]) => mockRpc(...args),
    functions: { invoke: (...args: unknown[]) => mockInvoke(...args) },
    from: (table: string) => {
      const filters: [string, string, unknown][] = [];
      mockQueries.push({ table, filters });
      let written: Row | null = null;
      let order: { column: string; ascending: boolean } | null = null;

      const result = () => {
        if (written) return { data: [written], error: null };
        const rows = (mockDb[table] ?? []).filter((row) =>
          filters.every(([op, column, value]) => {
            const actual = row[column] ?? null;
            if (op === 'not') return actual !== value;
            if (op === 'gte') return String(actual) >= String(value);
            if (op === 'lte') return String(actual) <= String(value);
            return actual === value;
          }),
        );
        if (order) {
          const { column, ascending } = order;
          rows.sort((a, b) => {
            const compared = String(a[column] ?? '').localeCompare(String(b[column] ?? ''));
            return ascending ? compared : -compared;
          });
        }
        return { data: rows, error: null };
      };

      const add = (op: string) => (column: string, value: unknown) => {
        filters.push([op, column, value]);
        return query;
      };
      const query = {
        select: () => query,
        eq: add('eq'),
        is: add('is'),
        gte: add('gte'),
        lte: add('lte'),
        not: (column: string, _operator: string, value: unknown) => {
          filters.push(['not', column, value]);
          return query;
        },
        order: (column: string, options?: { ascending?: boolean }) => {
          order = { column, ascending: options?.ascending !== false };
          return query;
        },
        upsert: (row: Row, options: unknown) => {
          mockUpsert(table, row, options);
          written = { id: 'new', hidden: false, ...row };
          return query;
        },
        single: async () => {
          const { data, error } = result();
          return { data: data[0] ?? null, error };
        },
        maybeSingle: async () => {
          const { data, error } = result();
          return { data: data[0] ?? null, error };
        },
        then: (resolve: (value: unknown) => unknown, reject?: (reason: unknown) => unknown) =>
          Promise.resolve(result()).then(resolve, reject),
      };
      return query;
    },
  },
}));

jest.mock('expo-file-system/legacy', () => ({}));
jest.mock('@/lib/authHeader', () => ({ authHeader: async () => ({}) }));
jest.mock('@/lib/devHost', () => ({ nestDevBaseUrl: () => 'http://nest' }));
jest.mock('@/features/daily/dailySync', () => ({ syncDailyFlags: jest.fn(async () => undefined) }));
jest.mock('@/features/muse/services/museApi', () => ({ sendOutfitFeedback: jest.fn() }));
jest.mock('@/features/auth/userProfile', () => ({
  authErrorMessage: (error: { message?: string }) => error?.message ?? 'Something went wrong.',
  fetchUserProfile: jest.fn(),
}));
jest.mock('@/features/notifications/eventReminders', () => ({
  syncEventReminders: jest.fn(async () => undefined),
}));
jest.mock('react-native', () => ({
  Alert: { alert: (...args: unknown[]) => mockAlert(...args) },
  Platform: { OS: 'ios' },
}));

import type { ClosetteUserProfile } from '@/features/auth/types';
import { monthOf } from '@/features/calendar/dates';
import {
  registerCalendarRefresh,
  registerClosetRefresh,
  registerSavedOutfitsRefresh,
} from '@/features/calendar/outfitRefresh';
import { placeOutfit } from '@/features/calendar/placeOutfit';
import { fetchReminderDays } from '@/features/calendar/services/eventsApi';
import {
  fetchDay,
  fetchDaysInRange,
  fetchMonth,
  fetchSavedOutfits,
  isOutfitSaved,
} from '@/features/calendar/services/outfitsApi';
import {
  clearDailyOutfitsWithItem,
  dailyStorageKey,
  loadCachedDailyOutfit,
  localDateKey,
  saveCachedDailyOutfit,
} from '@/features/daily/dailyStore';
import type { DailyOutfitData, DailyOutfitPiece } from '@/features/daily/types';
import { syncEventReminders } from '@/features/notifications/eventReminders';

import {
  deleteItemsPermanently,
  fetchClosetGarments,
  fetchTrashedGarments,
  restoreItems,
  trashItems,
} from '../services/closetApi';
import { confirmPermanentDelete, daysLeftText, deletedText, restoreTrashedItem } from '../trash';

type Button = { text: string; style?: string; onPress?: () => void };

const profile = { id: 'u1' } as unknown as ClosetteUserProfile;
const piece = (id: string): DailyOutfitPiece => ({
  id,
  slot: 'top',
  name: id,
  imageUrl: `https://x/${id}.webp`,
  source: 'closet',
});

const reloadCloset = jest.fn(async () => undefined);
const reloadSaved = jest.fn(async () => undefined);
const reloadCalendar = jest.fn(async () => undefined);
let cleanups: (() => void)[] = [];
let confirm = true;

beforeEach(() => {
  jest.clearAllMocks();
  mockQueries.length = 0;
  mockStorage.clear();
  for (const key of Object.keys(mockDb)) delete mockDb[key];
  confirm = true;
  mockRpc.mockResolvedValue({ data: 1, error: null });
  mockInvoke.mockResolvedValue({ data: { deleted: 1, refused: [], errors: [] }, error: null });
  mockAlert.mockImplementation((_title: string, _message: string, buttons?: Button[]) => {
    buttons?.find((button) => (confirm ? button.style === 'destructive' : button.style === 'cancel'))
      ?.onPress?.();
  });
  cleanups = [
    registerClosetRefresh('u1', reloadCloset),
    registerSavedOutfitsRefresh('u1', reloadSaved),
    registerCalendarRefresh('u1', reloadCalendar),
  ];
});

afterEach(() => cleanups.forEach((cleanup) => cleanup()));

describe('daysLeftText', () => {
  const start = new Date(2026, 11, 1, 12, 0, 0);
  const at = (days: number, hours = 0) => new Date(2026, 11, 1 + days, 12 + hours, 0, 0);

  it.each([
    ['just trashed', at(0), '10 days left'],
    ['after 3 days', at(3), '7 days left'],
    ['after 8 days', at(8), '2 days left'],
    ['after 9 days', at(9), '1 day left'],
    ['on the last day', new Date(2026, 11, 11, 8, 0, 0), 'Last day'],
    ['after 10 days', at(10), 'Last day'],
    ['past 10 days', at(12), 'Last day'],
  ])('%s', (_label, now, expected) => {
    expect(daysLeftText(start.toISOString(), now)).toBe(expected);
  });
});

describe('deletedText', () => {
  const start = new Date(2026, 11, 1, 22, 0, 0);

  it.each([
    ['the same day', new Date(2026, 11, 1, 23, 0, 0), 'Deleted today'],
    ['the next morning', new Date(2026, 11, 2, 7, 0, 0), 'Deleted yesterday'],
    ['four days later', new Date(2026, 11, 5, 7, 0, 0), 'Deleted 4 days ago'],
  ])('%s', (_label, now, expected) => {
    expect(deletedText(start.toISOString(), now)).toBe(expected);
  });
});

describe('closet data', () => {
  beforeEach(() => {
    mockDb.garments = [
      { id: 'active', profile_id: 'u1', trashed_at: null, color: null },
      { id: 'recent', profile_id: 'u1', trashed_at: '2026-12-26T10:00:00Z', color: null },
      { id: 'old', profile_id: 'u1', trashed_at: '2026-12-20T10:00:00Z', color: null },
      { id: 'other', profile_id: 'u2', trashed_at: '2026-12-19T10:00:00Z', color: null },
    ];
  });

  it('fetchClosetGarments filters out trashed items', async () => {
    const rows = await fetchClosetGarments('u1');
    expect(rows.map((row) => row.id)).toEqual(['active']);
    expect(mockQueries[0]).toEqual({
      table: 'garments',
      filters: expect.arrayContaining([['is', 'trashed_at', null]]),
    });
  });

  it('fetchTrashedGarments returns the items closest to deletion first', async () => {
    const rows = await fetchTrashedGarments('u1');
    expect(rows.map((row) => row.id)).toEqual(['old', 'recent']);
  });

  it('calls the trash RPCs and the permanent deletion function', async () => {
    await trashItems(['a']);
    await restoreItems(['a']);
    expect(mockRpc).toHaveBeenCalledWith('trash_garments', { p_ids: ['a'] });
    expect(mockRpc).toHaveBeenCalledWith('restore_garments', { p_ids: ['a'] });

    await deleteItemsPermanently(['a']);
    await deleteItemsPermanently('all');
    expect(mockInvoke).toHaveBeenCalledWith('empty-trash', { body: { ids: ['a'] } });
    expect(mockInvoke).toHaveBeenCalledWith('empty-trash', { body: { all: true } });
  });

  it('throws when a request fails', async () => {
    const error = new Error('offline');
    mockRpc.mockResolvedValue({ data: null, error });
    mockInvoke.mockResolvedValue({ data: null, error });
    await expect(trashItems(['a'])).rejects.toBe(error);
    await expect(restoreItems(['a'])).rejects.toBe(error);
    await expect(deleteItemsPermanently('all')).rejects.toBe(error);
  });
});

describe('hidden outfits', () => {
  beforeEach(() => {
    mockDb.saved_outfits = [
      { id: 'visible', user_id: 'u1', name: 'Visible', pieces: [piece('a')], pieces_key: 'a', hidden: false },
      { id: 'hidden', user_id: 'u1', name: 'Hidden', pieces: [piece('b')], pieces_key: 'b', hidden: true },
    ];
    mockDb.outfit_days = [
      { id: 'd1', user_id: 'u1', day: '2099-01-01', status: 'planned', pieces: [piece('b')], hidden: true },
      { id: 'd2', user_id: 'u1', day: '2099-01-02', status: 'planned', pieces: [piece('a')], hidden: false },
      { id: 'd3', user_id: 'u1', day: '2099-01-03', status: 'worn', pieces: [piece('b')], hidden: false },
    ];
  });

  it('reads only visible saved outfits and days, including worn days', async () => {
    expect((await fetchSavedOutfits('u1')).map((row) => row.id)).toEqual(['visible']);
    expect(await isOutfitSaved('u1', [piece('b')])).toBe(false);
    expect((await fetchMonth('u1', monthOf('2099-01-01'))).map((row) => row.id)).toEqual(['d2', 'd3']);
    expect((await fetchDaysInRange('u1', '2099-01-01', '2099-01-31')).map((row) => row.id)).toEqual([
      'd2',
      'd3',
    ]);
    expect(await fetchDay('u1', '2099-01-01')).toBeNull();
    expect((await fetchDay('u1', '2099-01-03'))?.status).toBe('worn');
    const reminders = await fetchReminderDays('u1', '2099-01-01', '2099-01-31');
    expect([...reminders.outfitDays]).toEqual(['2099-01-02', '2099-01-03']);
  });

  it('plans over a hidden day without asking to replace it', async () => {
    const placed = await placeOutfit('u1', '2099-01-01', { pieces: [piece('c')] });
    expect(mockAlert).not.toHaveBeenCalled();
    expect(mockUpsert).toHaveBeenCalledWith(
      'outfit_days',
      expect.objectContaining({ user_id: 'u1', day: '2099-01-01', status: 'planned' }),
      { onConflict: 'user_id,day' },
    );
    expect(placed?.pieces.map((item) => item.id)).toEqual(['c']);
  });

  it('still asks before replacing a visible planned outfit', async () => {
    confirm = false;
    await expect(placeOutfit('u1', '2099-01-02', { pieces: [piece('c')] })).resolves.toBeNull();
    expect(mockAlert.mock.calls[0][0]).toBe('Replace this outfit?');
    expect(mockUpsert).not.toHaveBeenCalled();
  });
});

describe('Trash actions', () => {
  it('restores an item, reloads the closet and outfits, and syncs reminders', async () => {
    await clearDailyOutfitsWithItem('u1', 'g1');
    await expect(restoreTrashedItem('u1', 'g1', profile)).resolves.toBe(true);

    expect(mockRpc).toHaveBeenCalledWith('restore_garments', { p_ids: ['g1'] });
    expect(reloadCloset).toHaveBeenCalledTimes(1);
    expect(reloadSaved).toHaveBeenCalledTimes(1);
    expect(reloadCalendar).toHaveBeenCalledTimes(1);
    expect(syncEventReminders).toHaveBeenCalledWith('u1', profile);

    const today = localDateKey();
    const outfit: DailyOutfitData = {
      dateKey: today,
      recommendationId: '',
      outfitId: '',
      pieces: [piece('g1')],
      reason: '',
      reasons: [],
      occasion: 'casual',
    };
    await saveCachedDailyOutfit('u1', outfit);
    expect(mockStorage.has(dailyStorageKey('u1', today))).toBe(true);
    expect((await loadCachedDailyOutfit('u1', today))?.pieces[0].id).toBe('g1');
  });

  it('shows an error and changes nothing when restoring fails', async () => {
    mockRpc.mockResolvedValue({ data: null, error: new Error('Network request failed') });
    await expect(restoreTrashedItem('u1', 'g1', profile)).resolves.toBe(false);
    expect(mockAlert).toHaveBeenCalledWith('Could not restore', 'Network request failed');
    expect(reloadCloset).not.toHaveBeenCalled();
    expect(reloadSaved).not.toHaveBeenCalled();
    expect(syncEventReminders).not.toHaveBeenCalled();
  });

  it('asks before emptying Trash', async () => {
    confirm = false;
    await expect(confirmPermanentDelete('u1', 'all', { profile })).resolves.toBe(false);
    expect(mockAlert).toHaveBeenCalledWith(
      'Empty Trash?',
      "This can't be undone.",
      expect.any(Array),
      expect.any(Object),
    );
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(reloadCloset).not.toHaveBeenCalled();

    confirm = true;
    await expect(confirmPermanentDelete('u1', 'all', { profile })).resolves.toBe(true);
    expect(mockInvoke).toHaveBeenCalledWith('empty-trash', { body: { all: true } });
    expect(reloadCloset).toHaveBeenCalledTimes(1);
    expect(syncEventReminders).toHaveBeenCalledWith('u1', profile);
  });

  it('asks before deleting one item permanently and shows refused items and errors', async () => {
    mockInvoke.mockResolvedValue({
      data: { deleted: 0, refused: ['g1'], errors: [{ id: 'g2', message: 'Photo could not be deleted.' }] },
      error: null,
    });
    await confirmPermanentDelete('u1', ['g1'], { profile });
    expect(mockAlert.mock.calls[0].slice(0, 2)).toEqual([
      'Delete permanently?',
      "This can't be undone.",
    ]);
    expect(mockAlert).toHaveBeenLastCalledWith(
      'Could not finish deleting',
      "1 item couldn't be deleted permanently.\nPhoto could not be deleted.",
    );
    expect(reloadSaved).toHaveBeenCalledTimes(1);
  });

  it('changes nothing when permanent deletion fails offline', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('Network request failed') });
    const onDeleted = jest.fn();
    await expect(
      confirmPermanentDelete('u1', 'all', { profile, onDeleted }),
    ).resolves.toBe(false);
    expect(mockAlert).toHaveBeenLastCalledWith('Could not delete', 'Network request failed');
    expect(onDeleted).not.toHaveBeenCalled();
    expect(reloadCloset).not.toHaveBeenCalled();
    expect(syncEventReminders).not.toHaveBeenCalled();
  });
});
