import type { DailyOutfitPiece } from '@/features/daily/types';

import type { DayKey } from './dates';

export type OutfitDayStatus = 'planned' | 'worn';

/** What is written to a day or saved. */
export type OutfitInput = {
  pieces: DailyOutfitPiece[];
  occasion?: string | null;
  recommendationId?: string | null;
  outfitId?: string | null;
};

export type OutfitDay = {
  id: string;
  day: DayKey;
  status: OutfitDayStatus;
  wasPlanned: boolean;
  pieces: DailyOutfitPiece[];
  occasion: string | null;
  note: string | null;
  recommendationId: string | null;
  outfitId: string | null;
};

export type CalendarEvent = {
  id: string;
  day: DayKey;
  title: string;
  /** Reminded about the evening before. */
  important: boolean;
  createdAt: string;
};

/** What the user fills in. */
export type EventInput = Pick<CalendarEvent, 'day' | 'title' | 'important'>;

export type SavedOutfitSource = 'daily' | 'muse' | 'calendar';

export type SavedOutfit = {
  id: string;
  name: string;
  pieces: DailyOutfitPiece[];
  piecesKey: string;
  occasion: string | null;
  source: SavedOutfitSource;
  recommendationId: string | null;
  outfitId: string | null;
  createdAt: string;
};

export type WearStats = { count: number; lastDay: DayKey | null };
