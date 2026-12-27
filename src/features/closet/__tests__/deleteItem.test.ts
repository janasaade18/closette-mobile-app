/// <reference types="jest" />
/// <reference types="node" />

const mockStorage = new Map<string, string>();
const mockRpc = jest.fn();
const mockAlert = jest.fn();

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
  supabase: { rpc: (...args: unknown[]) => mockRpc(...args) },
}));

jest.mock('@/features/closet/services/closetApi', () => ({
  deleteClosetGarment: jest.fn(),
  trashItems: jest.fn(),
  garmentDisplayName: () => 'T-shirt',
  garmentColorName: () => 'White',
}));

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

import AsyncStorage from '@react-native-async-storage/async-storage';
import { readFileSync } from 'fs';
import { join } from 'path';

import type { ClosetteUserProfile } from '@/features/auth/types';
import { fetchUserProfile } from '@/features/auth/userProfile';
import {
  registerCalendarRefresh,
  registerClosetRefresh,
  registerSavedOutfitsRefresh,
} from '@/features/calendar/outfitRefresh';
import {
  dailyStorageKey,
  localDateKey,
  subscribeDeletedGarments,
  yesterdayDateKey,
} from '@/features/daily/dailyStore';
import { loadShownOutfits, shownHistoryStorageKey } from '@/features/daily/recentOutfits';
import type { DailyOutfitData } from '@/features/daily/types';
import { syncEventReminders } from '@/features/notifications/eventReminders';

import { confirmAndDeleteItem, deleteItemMessage } from '../deleteItem';
import { deleteClosetGarment, trashItems } from '../services/closetApi';
import type { ClosetGarment } from '../types';

type Button = { text: string; onPress?: () => void };

const user = { id: 'user-1' };
const profile = { id: 'user-1', event_reminders_enabled: true } as unknown as ClosetteUserProfile;
const garment = { id: 'g-1', category: 'tops', subcategory: 't-shirt' } as ClosetGarment;
const normal = 'You can restore it for 10 days.';

const mockDelete = trashItems as jest.Mock;
const mockSync = syncEventReminders as jest.Mock;
const reloadCloset = jest.fn(async () => undefined);
const reloadSaved = jest.fn(async () => undefined);
const refreshCalendar = jest.fn(async () => undefined);
const deletedListener = jest.fn();
let cleanups: (() => void)[] = [];
let answer: 'Move to Trash' | 'Cancel' = 'Move to Trash';

function usage(saved_count: number, planned_count: number, worn_count: number) {
  mockRpc.mockResolvedValue({ data: { saved_count, planned_count, worn_count }, error: null });
}

function outfit(dateKey: string, ids: string[]): DailyOutfitData {
  return {
    dateKey,
    recommendationId: 'rec',
    outfitId: 'outfit',
    pieces: ids.map((id) => ({ id, slot: 'top', name: id, imageUrl: null, source: 'closet' })),
    reason: '',
    reasons: [],
    occasion: 'casual',
  };
}

async function seed(todayIds: string[], yesterdayIds: string[]) {
  const today = localDateKey();
  const yesterday = yesterdayDateKey();
  mockStorage.set(dailyStorageKey(user.id, today), JSON.stringify(outfit(today, todayIds)));
  mockStorage.set(dailyStorageKey(user.id, yesterday), JSON.stringify(outfit(yesterday, yesterdayIds)));
  mockStorage.set(
    shownHistoryStorageKey(user.id),
    JSON.stringify({ [today]: todayIds, [yesterday]: yesterdayIds }),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockStorage.clear();
  answer = 'Move to Trash';
  usage(0, 0, 0);
  mockDelete.mockResolvedValue({ deleted: true });
  mockAlert.mockImplementation((_title: string, _message: string, buttons?: Button[]) => {
    buttons?.find((button) => button.text === answer)?.onPress?.();
  });
  cleanups = [
    registerClosetRefresh(user.id, reloadCloset),
    registerSavedOutfitsRefresh(user.id, reloadSaved),
    registerCalendarRefresh(user.id, refreshCalendar),
    subscribeDeletedGarments(user.id, deletedListener),
  ];
});

afterEach(() => {
  cleanups.forEach((cleanup) => cleanup());
});

describe('delete item message', () => {
  it.each([
    [2, 0, 0, `${normal} 2 saved outfits will be hidden until you restore it.`],
    [1, 0, 0, `${normal} 1 saved outfit will be hidden until you restore it.`],
    [0, 1, 0, `${normal} 1 planned day will be hidden until you restore it.`],
    [0, 3, 0, `${normal} 3 planned days will be hidden until you restore it.`],
    [1, 1, 0, `${normal} 1 saved outfit and 1 planned day will be hidden until you restore it.`],
    [2, 1, 0, `${normal} 2 saved outfits and 1 planned day will be hidden until you restore it.`],
    [1, 2, 0, `${normal} 1 saved outfit and 2 planned days will be hidden until you restore it.`],
    [0, 0, 3, normal],
    [0, 0, 1, normal],
    [2, 1, 3, `${normal} 2 saved outfits and 1 planned day will be hidden until you restore it.`],
    [0, 0, 0, normal],
  ])('saved %i, planned %i, worn %i', (saved, planned, worn, expected) => {
    expect(
      deleteItemMessage(garment, { saved_count: saved, planned_count: planned, worn_count: worn }),
    ).toBe(expected);
  });

  it('asks for usage before confirming and shows it', async () => {
    usage(2, 1, 0);
    answer = 'Cancel';
    await expect(confirmAndDeleteItem(garment, user, { profile })).resolves.toBe(false);
    expect(mockRpc).toHaveBeenCalledWith('garment_outfit_usage', { p_garment: 'g-1' });
    expect(mockAlert).toHaveBeenCalledWith(
      'Move to Trash?',
      `${normal} 2 saved outfits and 1 planned day will be hidden until you restore it.`,
      expect.any(Array),
      expect.any(Object),
    );
    expect(mockDelete).not.toHaveBeenCalled();
    expect(reloadSaved).not.toHaveBeenCalled();
  });

  it('shows the normal message when the usage RPC returns an error', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'failed' } });
    answer = 'Cancel';
    await confirmAndDeleteItem(garment, user, { profile });
    expect(mockAlert.mock.calls[0][1]).toBe(normal);
  });

  it('shows the normal message when the usage RPC throws', async () => {
    mockRpc.mockRejectedValue(new Error('offline'));
    answer = 'Cancel';
    await confirmAndDeleteItem(garment, user, { profile });
    expect(mockAlert.mock.calls[0][1]).toBe(normal);
  });
});

describe('confirmAndDeleteItem', () => {
  it('shows the error and changes nothing locally when moving to Trash fails offline', async () => {
    await seed(['g-1', 'g-2'], ['g-1']);
    const before = new Map(mockStorage);
    jest.clearAllMocks();
    mockDelete.mockRejectedValue(new Error('Network request failed'));
    const onDeleted = jest.fn();

    await expect(confirmAndDeleteItem(garment, user, { profile, onDeleted })).resolves.toBe(false);

    expect(mockAlert).toHaveBeenLastCalledWith('Could not move to Trash', 'Network request failed');
    expect(reloadCloset).not.toHaveBeenCalled();
    expect(reloadSaved).not.toHaveBeenCalled();
    expect(refreshCalendar).not.toHaveBeenCalled();
    expect(mockSync).not.toHaveBeenCalled();
    expect(deletedListener).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(AsyncStorage.removeItem).not.toHaveBeenCalled();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    expect(mockStorage).toEqual(before);
  });

  it('reloads outfits, syncs reminders and clears daily outfits containing the item', async () => {
    const today = localDateKey();
    const yesterday = yesterdayDateKey();
    await seed(['g-1', 'g-2'], ['g-1', 'g-3']);
    const onDeleted = jest.fn();

    await expect(confirmAndDeleteItem(garment, user, { profile, onDeleted })).resolves.toBe(true);

    expect(mockDelete).toHaveBeenCalledWith(['g-1']);
    expect(deleteClosetGarment).not.toHaveBeenCalled();
    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(reloadCloset).toHaveBeenCalledTimes(1);
    expect(reloadSaved).toHaveBeenCalledTimes(1);
    expect(refreshCalendar).toHaveBeenCalledTimes(1);
    expect(mockSync).toHaveBeenCalledWith('user-1', profile);
    expect(mockStorage.has(dailyStorageKey(user.id, today))).toBe(false);
    expect(mockStorage.has(dailyStorageKey(user.id, yesterday))).toBe(false);
    expect(await loadShownOutfits(user.id)).toEqual({});
    expect(deletedListener).toHaveBeenCalledWith('g-1');
  });

  it('keeps daily outfits that do not contain the item', async () => {
    const today = localDateKey();
    const yesterday = yesterdayDateKey();
    await seed(['g-2'], ['g-1']);
    const kept = mockStorage.get(dailyStorageKey(user.id, today));

    await confirmAndDeleteItem(garment, user, { profile });

    expect(mockStorage.get(dailyStorageKey(user.id, today))).toBe(kept);
    expect(mockStorage.has(dailyStorageKey(user.id, yesterday))).toBe(false);
    expect(await loadShownOutfits(user.id)).toEqual({ [today]: ['g-2'] });
  });

  it('leaves all daily data alone when neither day contains the item', async () => {
    await seed(['g-2'], ['g-3']);
    const before = new Map(mockStorage);

    await confirmAndDeleteItem(garment, user, { profile });

    expect(mockStorage).toEqual(before);
    expect(mockStorage.has(shownHistoryStorageKey(user.id))).toBe(true);
  });

  it('loads the profile when the caller does not pass one', async () => {
    (fetchUserProfile as jest.Mock).mockResolvedValue(profile);
    await confirmAndDeleteItem(garment, user);
    expect(mockSync).toHaveBeenCalledWith('user-1', profile);
  });

  it('does not refresh another user\'s outfits', async () => {
    const other = jest.fn(async () => undefined);
    cleanups.push(registerSavedOutfitsRefresh('user-2', other));
    await confirmAndDeleteItem(garment, user, { profile });
    expect(other).not.toHaveBeenCalled();
  });
});

describe('delete buttons', () => {
  it.each([
    'src/features/closet/screens/MyClosetScreen.tsx',
    'src/features/daily/screens/TodayOutfitScreen.tsx',
  ])('%s uses the shared delete flow', (file) => {
    const source = readFileSync(join(process.cwd(), file), 'utf8');
    expect(source).toMatch(
      /import\s*\{\s*confirmAndDeleteItem\s*\}\s*from\s*['"]@\/features\/closet\/deleteItem['"]/,
    );
    expect(source).toMatch(/confirmAndDeleteItem\(\s*(selectedGarment|garment)\s*,\s*user\b/);
    expect(source).not.toMatch(/\bdeleteClosetGarment\b/);
  });
});
