/// <reference types="jest" />

const mockMemoryStorage = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockMemoryStorage.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockMemoryStorage.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      mockMemoryStorage.delete(key);
    }),
  },
}));

const mockRecommendOutfits = jest.fn();
const mockSendOutfitFeedback = jest.fn();

jest.mock('@/features/muse/services/museApi', () => ({
  recommendOutfits: (...args: unknown[]) => mockRecommendOutfits(...args),
  sendOutfitFeedback: (...args: unknown[]) => mockSendOutfitFeedback(...args),
}));

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import type { ClosetGarment } from '@/features/closet/types';

import {
  fetchDailyOutfitForOccasion,
  formatOccasionFallback,
  OCCASION_CHIPS,
  pickOccasion,
  resolveTodayOccasion,
  saveTodayOccasion,
} from '../occasion';

const WEEKDAY = new Date(2026, 11, 23, 10, 0, 0); // Wed Dec 23, 2026
const NEXT_WEEKDAY = new Date(2026, 11, 24, 10, 0, 0); // Thu Dec 24, 2026
const SATURDAY = new Date(2026, 11, 26, 10, 0, 0); // Sat Dec 26, 2026
const SUNDAY = new Date(2026, 11, 27, 10, 0, 0); // Sun Dec 27, 2026

beforeEach(() => {
  mockMemoryStorage.clear();
  mockRecommendOutfits.mockReset();
  mockSendOutfitFeedback.mockReset();
});

describe('pickOccasion', () => {
  it.each<[string, string[], Date, string]>([
    ['weekday + Work', ['Work'], WEEKDAY, 'work'],
    ['weekday + Work and Uni (Work wins)', ['Uni', 'Work'], WEEKDAY, 'work'],
    ['weekday + Uni only', ['Uni'], WEEKDAY, 'smart-casual'],
    ['weekday + Going out only', ['Going out'], WEEKDAY, 'casual'],
    ['weekday + Gym only (never auto)', ['Gym'], WEEKDAY, 'casual'],
    ['weekday + Events only (never auto)', ['Events'], WEEKDAY, 'casual'],
    ['weekday + Travel only (never auto)', ['Travel'], WEEKDAY, 'casual'],
    ['weekday + Gym/Events/Travel (never auto)', ['Gym', 'Events', 'Travel'], WEEKDAY, 'casual'],
    ['weekday + none', [], WEEKDAY, 'casual'],
    ['saturday + Going out', ['Going out'], SATURDAY, 'smart-casual'],
    ['sunday + Going out + Work', ['Work', 'Going out'], SUNDAY, 'smart-casual'],
    ['saturday + Work only', ['Work'], SATURDAY, 'casual'],
    ['sunday + Uni only', ['Uni'], SUNDAY, 'casual'],
    ['saturday + Gym/Events/Travel (never auto)', ['Gym', 'Events', 'Travel'], SATURDAY, 'casual'],
    ['sunday + none', [], SUNDAY, 'casual'],
  ])('%s -> %s', (_label, occasions, date, expected) => {
    expect(pickOccasion(occasions, date)).toBe(expected);
  });

  it('defaults to casual when commonOccasions is null or undefined', () => {
    expect(pickOccasion(null, WEEKDAY)).toBe('casual');
    expect(pickOccasion(undefined, SATURDAY)).toBe('casual');
  });
});

describe('per-day occasion persistence', () => {
  it('remembers a chosen occasion for today only and resets the next day', async () => {
    await saveTodayOccasion('user-1', { chipId: 'events', occasion: 'formal' }, '2026-12-23');

    const sameDay = await resolveTodayOccasion('user-1', ['Work'], WEEKDAY);
    expect(sameDay.id).toBe('events');
    expect(sameDay.occasion).toBe('formal');

    const nextDay = await resolveTodayOccasion('user-1', ['Work'], NEXT_WEEKDAY);
    expect(nextDay.id).toBe('work');
    expect(nextDay.occasion).toBe('work');
  });
});

describe('formatOccasionFallback', () => {
  it('formats fallback message using chip labels', () => {
    expect(
      formatOccasionFallback({
        occasionFallback: true,
        occasionRequested: 'formal',
        occasionUsed: 'work',
        occasionChipId: 'events',
      }),
    ).toBe("Nothing in your closet fits Events yet, so here's a Work look.");
  });

  it('returns null when occasionFallback is false', () => {
    expect(
      formatOccasionFallback({
        occasionFallback: false,
        occasionRequested: 'formal',
        occasionUsed: 'formal',
        occasionChipId: 'events',
      }),
    ).toBeNull();
  });
});

describe('fetchDailyOutfitForOccasion (chip change)', () => {
  it('fetches a new outfit for the chip occasion WITHOUT calling sendOutfitFeedback / dislike', async () => {
    const garment = {
      id: 'g-1',
      category: 'tops',
      subcategory: 't-shirt',
      cutout_url: 'https://example.com/tee.png',
    } as unknown as ClosetGarment;

    mockRecommendOutfits.mockResolvedValue({
      api_version: '1',
      model_version: '1',
      status: 'ok',
      recommendation_id: 'rec-1',
      occasion_requested: 'athletic',
      occasion_used: 'casual',
      occasion_fallback: true,
      recommendations: [
        {
          outfit_id: 'outfit-1',
          items: ['g-1'],
          roles: { top: 'g-1' },
          score: 0.9,
          reasons: ['Comfy gym look'],
          reason_codes: [],
          signals_used: [],
          model_version: '1',
        },
      ],
    });

    const gymChip = OCCASION_CHIPS.find((c) => c.id === 'gym')!;
    const result = await fetchDailyOutfitForOccasion({
      userId: 'user-1',
      chip: gymChip,
      wardrobe: [garment],
      weather: { temperature_c: 20 },
      profile: null,
      date: WEEKDAY,
    });

    expect(mockSendOutfitFeedback).not.toHaveBeenCalled();
    expect(mockRecommendOutfits).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        occasion: 'athletic',
      }),
    );
    expect(result.status).toBe('ready');
    if (result.status === 'ready') {
      expect(result.outfit.occasionChipId).toBe('gym');
      expect(result.outfit.occasionRequested).toBe('athletic');
      expect(result.outfit.occasionUsed).toBe('casual');
      expect(result.outfit.occasionFallback).toBe(true);
    }

    const persisted = await resolveTodayOccasion('user-1', ['Work'], WEEKDAY);
    expect(persisted.id).toBe('gym');
  });
});
