/// <reference types="jest" />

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

const mockRecommendOutfits = jest.fn();
const mockSendOutfitFeedback = jest.fn();

jest.mock('@/features/muse/services/museApi', () => ({
  recommendOutfits: (...args: unknown[]) => mockRecommendOutfits(...args),
  sendOutfitFeedback: (...args: unknown[]) => mockSendOutfitFeedback(...args),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {},
}));

import { piecesKey } from '@/features/calendar/outfits';
import type { OutfitDay } from '@/features/calendar/types';
import type { ClosetGarment } from '@/features/closet/types';

import {
  MISSING_PLAN_PIECE_NOTICE,
  resolveDailyOutfit,
  restoreTodayPlan,
} from '../dailyLoader';
import { dismissedKeyFor, loadCachedDailyOutfit, saveCachedDailyOutfit } from '../dailyStore';
import { fetchDailyOutfitForOccasion, OCCASION_CHIPS } from '../occasion';
import {
  buildRecentOutfits,
  buildRecentWornMap,
  recordShownOutfit,
  wornRecentlyLabel,
} from '../recentOutfits';
import type { DailyOutfitData, DailyOutfitPiece } from '../types';

const TODAY = new Date(2026, 11, 23, 10, 0, 0); // Wed 2026-12-23
const TODAY_KEY = '2026-12-23';

function makeGarment(id: string, category = 'tops', subcategory = 't-shirt'): ClosetGarment {
  return {
    id,
    category,
    subcategory,
    cutout_url: `https://example.com/${id}.png`,
  } as unknown as ClosetGarment;
}

function makePiece(
  id: string,
  slot: DailyOutfitPiece['slot'] = 'top',
  source: 'closet' | 'shop' = 'closet',
): DailyOutfitPiece {
  return {
    id,
    slot,
    name: `Piece ${id}`,
    imageUrl: `https://example.com/${id}.png`,
    source,
  };
}

function makePlan(overrides: Partial<OutfitDay> = {}): OutfitDay {
  return {
    id: 'day-1',
    day: TODAY_KEY,
    status: 'planned',
    wasPlanned: true,
    pieces: [makePiece('g-top', 'top'), makePiece('g-bottom', 'bottom')],
    occasion: 'work',
    note: 'Client presentation',
    recommendationId: 'rec-plan',
    outfitId: 'outfit-plan',
    ...overrides,
  };
}

function makeMuseResponse(outfitId: string, itemIds: string[]) {
  return {
    api_version: '1',
    model_version: '1',
    status: 'ok',
    recommendation_id: `rec-${outfitId}`,
    occasion_requested: 'casual',
    occasion_used: 'casual',
    occasion_fallback: false,
    recommendations: [
      {
        outfit_id: outfitId,
        items: itemIds,
        roles: { top: itemIds[0], bottom: itemIds[1] },
        score: 0.9,
        reasons: ['Fresh Muse look'],
        reason_codes: [],
        signals_used: [],
        model_version: '1',
      },
    ],
  };
}

beforeEach(() => {
  mockStorage.clear();
  mockRecommendOutfits.mockReset();
  mockSendOutfitFeedback.mockReset();
});

describe('DAILY-2 load order & planned outfit', () => {
  it('prefers today calendar plan over saved daily outfit and Muse (even when Muse is down)', async () => {
    const wardrobe = [makeGarment('g-top'), makeGarment('g-bottom', 'bottoms', 'jeans')];
    const plan = makePlan();

    const savedDaily: DailyOutfitData = {
      dateKey: TODAY_KEY,
      recommendationId: 'rec-old',
      outfitId: 'outfit-old',
      pieces: [makePiece('g-top', 'top')],
      reason: 'Saved daily',
      reasons: [],
      occasion: 'casual',
    };
    await saveCachedDailyOutfit('u1', savedDaily);

    const museDown = jest.fn(async () => {
      throw new Error('Muse is down');
    });

    const result = await resolveDailyOutfit({
      userId: 'u1',
      wardrobe,
      weather: {},
      profile: null,
      date: TODAY,
      deps: {
        fetchDay: async () => plan,
        isOutfitSaved: async () => false,
        recommend: museDown,
      },
    });

    expect(museDown).not.toHaveBeenCalled();
    expect(result.status).toBe('ready');
    if (result.status === 'ready') {
      expect(result.outfit.planned).toBe(true);
      expect(result.outfit.planNote).toBe('Client presentation');
      expect(result.chip.id).toBe('work');
      expect(result.outfit.pieces.map((p) => p.id)).toEqual(['g-top', 'g-bottom']);
    }
  });

  it('keeps a new look after the worn one was swapped for it', async () => {
    const wardrobe = [makeGarment('g-top'), makeGarment('g-bottom', 'bottoms', 'jeans'), makeGarment('g-new')];
    const worn = makePlan({ status: 'worn', wasPlanned: false });
    const open = () =>
      resolveDailyOutfit({
        userId: 'u1',
        wardrobe,
        weather: {},
        profile: null,
        date: TODAY,
        deps: { fetchDay: async () => worn, isOutfitSaved: async () => false, recommend: jest.fn() },
      });

    const first = await open();
    if (first.status !== 'ready') throw new Error(first.status);
    expect(first.outfit.worn).toBe(true);

    // Shuffle: another look is shown instead.
    await saveCachedDailyOutfit('u1', {
      ...first.outfit,
      pieces: [makePiece('g-new', 'top')],
      worn: false,
      dismissedPlanKey: dismissedKeyFor(first.outfit),
    });
    const second = await open();
    if (second.status !== 'ready') throw new Error(second.status);
    expect(second.outfit.pieces.map((piece) => piece.id)).toEqual(['g-new']);
    expect(second.outfit.worn).toBe(false);
  });

  it('uses saved daily outfit when no plan exists without calling Muse', async () => {
    const wardrobe = [makeGarment('g-top')];
    const savedDaily: DailyOutfitData = {
      dateKey: TODAY_KEY,
      recommendationId: 'rec-saved',
      outfitId: 'outfit-saved',
      pieces: [makePiece('g-top', 'top')],
      reason: 'Saved daily',
      reasons: [],
      occasion: 'casual',
      occasionChipId: 'everyday',
    };
    await saveCachedDailyOutfit('u1', savedDaily);

    const recommend = jest.fn();
    const result = await resolveDailyOutfit({
      userId: 'u1',
      wardrobe,
      weather: {},
      profile: null,
      date: TODAY,
      deps: {
        fetchDay: async () => null,
        recommend,
      },
    });

    expect(recommend).not.toHaveBeenCalled();
    expect(result.status).toBe('ready');
    if (result.status === 'ready') {
      expect(result.outfit.outfitId).toBe('outfit-saved');
      expect(result.outfit.planned).toBe(false);
    }
  });

  it('falls through to Muse with recent_outfits when neither plan nor saved outfit exists', async () => {
    const wardrobe = [makeGarment('g-top'), makeGarment('g-bottom', 'bottoms', 'jeans')];
    const recommend = jest.fn(async () => makeMuseResponse('muse-1', ['g-top', 'g-bottom']));

    const result = await resolveDailyOutfit({
      userId: 'u1',
      wardrobe,
      weather: { temperature_c: 21 },
      profile: null,
      date: TODAY,
      deps: {
        fetchDay: async () => null,
        buildRecent: async () => [{ days_ago: 1, items: ['g-prev'], worn: true }],
        recommend,
      },
    });

    expect(recommend).toHaveBeenCalledWith(
      expect.objectContaining({
        recentOutfits: [{ days_ago: 1, items: ['g-prev'], worn: true }],
      }),
    );
    expect(result.status).toBe('ready');
    if (result.status === 'ready') {
      expect(result.outfit.outfitId).toBe('muse-1');
    }
  });

  it('keeps the new picture of a piece whose cutout was fixed', async () => {
    const fixed = { ...makeGarment('g-1'), cutout_url: 'https://example.com/g-1.png?v=2' };
    await saveCachedDailyOutfit('u-fixed', {
      dateKey: TODAY_KEY,
      recommendationId: 'rec',
      outfitId: 'outfit',
      pieces: [
        { id: 'g-1', slot: 'top', name: 'Top', imageUrl: 'https://example.com/g-1.png', source: 'closet' },
      ],
      reason: '',
      reasons: [],
      occasion: 'casual',
    });
    const loaded = await resolveDailyOutfit({
      userId: 'u-fixed',
      wardrobe: [fixed],
      weather: {},
      profile: null,
      date: TODAY,
      deps: { fetchDay: async () => null, isOutfitSaved: async () => false, recommend: jest.fn() },
    });
    expect(loaded.status === 'ready' && loaded.outfit.pieces[0]?.imageUrl).toBe(fixed.cutout_url);
    // The phone's own copy as well: it is what comes back after the bookmark check.
    const stored = await loadCachedDailyOutfit('u-fixed', TODAY_KEY);
    expect(stored?.pieces[0]?.imageUrl).toBe(fixed.cutout_url);
  });

  it('keeps a dismissed plan away after reload until Back to my plan restores it, with NO dislike sent', async () => {
    const wardrobe = [
      makeGarment('g-top'),
      makeGarment('g-bottom', 'bottoms', 'jeans'),
      makeGarment('g-alt'),
    ];
    const plan = makePlan();
    const planKey = piecesKey(plan.pieces);

    mockRecommendOutfits.mockResolvedValue(makeMuseResponse('muse-gym', ['g-alt']));

    const gymChip = OCCASION_CHIPS.find((c) => c.id === 'gym')!;
    const switched = await fetchDailyOutfitForOccasion({
      userId: 'u1',
      chip: gymChip,
      wardrobe,
      weather: {},
      profile: null,
      date: TODAY,
      dismissedPlanKey: planKey,
      recentOutfits: [],
    });

    expect(mockSendOutfitFeedback).not.toHaveBeenCalled();
    expect(switched.status).toBe('ready');

    // Reopen / reload: dismissed plan must NOT come back.
    const recommend = jest.fn();
    const reloaded = await resolveDailyOutfit({
      userId: 'u1',
      wardrobe,
      weather: {},
      profile: null,
      date: TODAY,
      deps: {
        fetchDay: async () => plan,
        isOutfitSaved: async () => false,
        recommend,
      },
    });

    expect(recommend).not.toHaveBeenCalled();
    expect(reloaded.status).toBe('ready');
    if (reloaded.status === 'ready') {
      expect(reloaded.outfit.planned).toBe(false);
      expect(reloaded.outfit.outfitId).toBe('muse-gym');
      expect(reloaded.outfit.dismissedPlanKey).toBe(planKey);
    }

    // "Back to my plan" restores the plan and clears dismissedPlanKey.
    const restored = await restoreTodayPlan({
      userId: 'u1',
      wardrobe,
      weather: {},
      profile: null,
      date: TODAY,
      deps: {
        fetchDay: async () => plan,
        isOutfitSaved: async () => false,
      },
    });

    expect(restored.ok).toBe(true);
    if (restored.ok) {
      expect(restored.outfit.planned).toBe(true);
      expect(restored.outfit.dismissedPlanKey).toBeNull();
      expect(restored.chip.id).toBe('work');
    }
  });

  it('skips a plan with a deleted closet piece, shows message, and gets a Muse outfit', async () => {
    // g-bottom was deleted from wardrobe!
    const wardrobe = [makeGarment('g-top'), makeGarment('g-other', 'bottoms', 'trousers')];
    const plan = makePlan();
    const recommend = jest.fn(async () => makeMuseResponse('muse-fallback', ['g-top', 'g-other']));

    const result = await resolveDailyOutfit({
      userId: 'u1',
      wardrobe,
      weather: {},
      profile: null,
      date: TODAY,
      deps: {
        fetchDay: async () => plan,
        buildRecent: async () => [],
        recommend,
      },
    });

    expect(recommend).toHaveBeenCalledTimes(1);
    expect(result.status).toBe('ready');
    expect(result.planNotice).toBe(MISSING_PLAN_PIECE_NOTICE);
    if (result.status === 'ready') {
      expect(result.outfit.planned).toBe(false);
      expect(result.outfit.outfitId).toBe('muse-fallback');
    }
  });

  it('keeps a plan when a planned shop piece was removed and labels it shopUnavailable', async () => {
    const wardrobe = [makeGarment('g-top')];
    const plan = makePlan({
      pieces: [makePiece('g-top', 'top', 'closet'), makePiece('shop-1', 'accessory', 'shop')],
    });

    const result = await resolveDailyOutfit({
      userId: 'u1',
      wardrobe,
      weather: {},
      profile: null,
      date: TODAY,
      deps: {
        fetchDay: async () => plan,
        fetchActiveShopIds: async () => new Set(['other-shop-item']),
        isOutfitSaved: async () => false,
      },
    });

    expect(result.status).toBe('ready');
    if (result.status === 'ready') {
      expect(result.outfit.planned).toBe(true);
      const shopPiece = result.outfit.pieces.find((p) => p.id === 'shop-1');
      expect(shopPiece?.shopUnavailable).toBe(true);
    }
  });
});

describe('buildRecentOutfits (rotation history)', () => {
  it('prefers worn over shown, excludes today and >7 days ago', async () => {
    await recordShownOutfit('u1', '2026-12-23', ['g-today'], TODAY); // today - excluded
    await recordShownOutfit('u1', '2026-12-22', ['g-shown-1'], TODAY); // 1 day ago (beaten by worn)
    await recordShownOutfit('u1', '2026-12-21', ['g-shown-2'], TODAY); // 2 days ago (shown only)
    await recordShownOutfit('u1', '2026-12-16', ['g-shown-7'], TODAY); // 7 days ago (included)
    await recordShownOutfit('u1', '2026-12-15', ['g-shown-8'], TODAY); // 8 days ago (excluded)

    const calendarDays: OutfitDay[] = [
      makePlan({
        day: '2026-12-22',
        status: 'worn',
        pieces: [makePiece('g-worn-1', 'top')],
      }),
      makePlan({
        day: '2026-12-20',
        status: 'planned', // planned (not worn) must NOT count as worn
        pieces: [makePiece('g-planned-3', 'top')],
      }),
    ];

    const recent = await buildRecentOutfits({
      userId: 'u1',
      targetDate: TODAY,
      fetchRange: async () => calendarDays,
    });

    expect(recent).toEqual([
      { days_ago: 1, items: ['g-worn-1'], worn: true },
      { days_ago: 2, items: ['g-shown-2'], worn: false },
      { days_ago: 7, items: ['g-shown-7'], worn: false },
    ]);
  });

  it('computes whole local days_ago accurately around midnight in Asia/Beirut (23:59 and 00:01)', async () => {
    const prevTz = process.env.TZ;
    process.env.TZ = 'Asia/Beirut';
    try {
      // 2026-12-23 23:59 local time -> Dec 22 is 1 day ago
      const lateNight = new Date(2026, 11, 23, 23, 59, 0);
      // 2026-12-24 00:01 local time -> Dec 23 is 1 day ago, Dec 22 is 2 days ago
      const justAfterMidnight = new Date(2026, 11, 24, 0, 1, 0);

      const wornDec22 = makePlan({
        day: '2026-12-22',
        status: 'worn',
        pieces: [makePiece('g-22', 'top')],
      });
      const wornDec23 = makePlan({
        day: '2026-12-23',
        status: 'worn',
        pieces: [makePiece('g-23', 'top')],
      });

      const beforeMidnight = await buildRecentOutfits({
        userId: 'u1',
        targetDate: lateNight,
        fetchRange: async () => [wornDec22],
      });
      expect(beforeMidnight).toEqual([{ days_ago: 1, items: ['g-22'], worn: true }]);

      const afterMidnight = await buildRecentOutfits({
        userId: 'u1',
        targetDate: justAfterMidnight,
        fetchRange: async () => [wornDec22, wornDec23],
      });
      expect(afterMidnight).toEqual([
        { days_ago: 1, items: ['g-23'], worn: true },
        { days_ago: 2, items: ['g-22'], worn: true },
      ]);
    } finally {
      if (prevTz === undefined) delete process.env.TZ;
      else process.env.TZ = prevTz;
    }
  });

  it('returns empty list when history fails to load and never blocks Muse', async () => {
    const recent = await buildRecentOutfits({
      userId: 'u1',
      targetDate: TODAY,
      fetchRange: async () => {
        throw new Error('Network offline');
      },
    });
    expect(recent).toEqual([]);
  });
});

describe('Show why (wornRecentlyLabel)', () => {
  it('labels worn tops/dresses/bottoms within 3 days and ignores shoes/outerwear/accessories/non-worn', () => {
    const days: OutfitDay[] = [
      makePlan({
        day: '2026-12-22', // 1 day ago
        status: 'worn',
        pieces: [
          makePiece('top-1', 'top'),
          makePiece('shoes-1', 'shoes'),
          makePiece('outer-1', 'outer'),
          makePiece('acc-1', 'accessory'),
        ],
      }),
      makePlan({
        day: '2026-12-21', // 2 days ago
        status: 'worn',
        pieces: [makePiece('dress-2', 'dress')],
      }),
      makePlan({
        day: '2026-12-20', // 3 days ago
        status: 'worn',
        pieces: [makePiece('bottom-3', 'bottom')],
      }),
      makePlan({
        day: '2026-12-19', // 4 days ago (outside 3-day window)
        status: 'worn',
        pieces: [makePiece('top-4', 'top')],
      }),
      makePlan({
        day: '2026-12-22', // planned, NOT worn
        status: 'planned',
        pieces: [makePiece('top-planned', 'top')],
      }),
    ];

    const map = buildRecentWornMap(TODAY, days);

    expect(wornRecentlyLabel({ id: 'top-1', slot: 'top' }, map)).toBe('Worn yesterday');
    expect(wornRecentlyLabel({ id: 'dress-2', slot: 'dress' }, map)).toBe('Worn 2 days ago');
    expect(wornRecentlyLabel({ id: 'bottom-3', slot: 'bottom' }, map)).toBe('Worn 3 days ago');
    expect(wornRecentlyLabel({ id: 'top-4', slot: 'top' }, map)).toBeNull();
    expect(wornRecentlyLabel({ id: 'top-planned', slot: 'top' }, map)).toBeNull();
    expect(wornRecentlyLabel({ id: 'shoes-1', slot: 'shoes' }, map)).toBeNull();
    expect(wornRecentlyLabel({ id: 'outer-1', slot: 'outer' }, map)).toBeNull();
    expect(wornRecentlyLabel({ id: 'acc-1', slot: 'accessory' }, map)).toBeNull();
  });
});
