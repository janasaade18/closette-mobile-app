import type { DailyOutfitPiece } from '@/features/daily/types';
import type { OutfitDayRow, SavedOutfitRow } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

import { isDayKey, monthRange, type DayKey, type Month } from '../dates';
import {
  MAX_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  MAX_OUTFIT_PIECES,
  defaultOutfitName,
  piecesKey,
  readPieces,
} from '../outfits';
import type {
  OutfitDay,
  OutfitDayStatus,
  OutfitInput,
  SavedOutfit,
  SavedOutfitSource,
  WearStats,
} from '../types';

/** Every call names the user as well; row level security is what enforces it. */

function asDay(row: OutfitDayRow): OutfitDay {
  return {
    id: row.id,
    day: row.day,
    status: row.status,
    wasPlanned: row.was_planned,
    pieces: readPieces(row.pieces),
    occasion: row.occasion,
    note: row.note,
    recommendationId: row.recommendation_id,
    outfitId: row.outfit_id,
  };
}

function asSaved(row: SavedOutfitRow): SavedOutfit {
  return {
    id: row.id,
    name: row.name,
    pieces: readPieces(row.pieces),
    piecesKey: row.pieces_key,
    occasion: row.occasion,
    source: row.source,
    recommendationId: row.recommendation_id,
    outfitId: row.outfit_id,
    createdAt: row.created_at,
  };
}

function storedPieces(pieces: readonly DailyOutfitPiece[]): DailyOutfitPiece[] {
  const stored = readPieces(pieces).slice(0, MAX_OUTFIT_PIECES);
  if (!stored.length) {
    throw new Error('This outfit has no pieces to save.');
  }
  return stored;
}

// ---------------------------------------------------------------- days

export async function fetchMonth(userId: string, month: Month): Promise<OutfitDay[]> {
  const { first, last } = monthRange(month);
  const { data, error } = await supabase
    .from('outfit_days')
    .select('*')
    .eq('user_id', userId)
    .eq('hidden', false)
    .gte('day', first)
    .lte('day', last)
    .order('day', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(asDay);
}

export async function fetchDaysInRange(
  userId: string,
  first: DayKey,
  last: DayKey,
): Promise<OutfitDay[]> {
  const { data, error } = await supabase
    .from('outfit_days')
    .select('*')
    .eq('user_id', userId)
    .eq('hidden', false)
    .gte('day', first)
    .lte('day', last)
    .order('day', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(asDay);
}

export async function fetchDay(userId: string, day: DayKey): Promise<OutfitDay | null> {
  const { data, error } = await supabase
    .from('outfit_days')
    .select('*')
    .eq('user_id', userId)
    .eq('hidden', false)
    .eq('day', day)
    .maybeSingle();
  if (error) throw error;
  return data ? asDay(data) : null;
}

/** Puts an outfit on a day, replacing what was there. The day's note stays. */
export async function putOutfitOnDay(
  userId: string,
  day: DayKey,
  status: OutfitDayStatus,
  outfit: OutfitInput,
): Promise<OutfitDay> {
  if (!isDayKey(day)) throw new Error('That date is not valid.');
  const { data, error } = await supabase
    .from('outfit_days')
    .upsert(
      {
        user_id: userId,
        day,
        status,
        was_planned: status === 'planned',
        pieces: storedPieces(outfit.pieces),
        occasion: outfit.occasion ?? null,
        recommendation_id: outfit.recommendationId || null,
        outfit_id: outfit.outfitId || null,
      },
      { onConflict: 'user_id,day' },
    )
    .select('*')
    .single();
  if (error) throw error;
  return asDay(data);
}

async function updateDay(
  userId: string,
  day: DayKey,
  fields: { status?: OutfitDayStatus; note?: string | null },
): Promise<OutfitDay> {
  const { data, error } = await supabase
    .from('outfit_days')
    .update(fields)
    .eq('user_id', userId)
    .eq('day', day)
    .select('*')
    .single();
  if (error) throw error;
  return asDay(data);
}

export function markDayWorn(userId: string, day: DayKey) {
  return updateDay(userId, day, { status: 'worn' });
}

export function setDayNote(userId: string, day: DayKey, note: string) {
  return updateDay(userId, day, { note: note.trim().slice(0, MAX_NOTE_LENGTH) || null });
}

export async function removeDay(userId: string, day: DayKey): Promise<void> {
  const { error } = await supabase.from('outfit_days').delete().eq('user_id', userId).eq('day', day);
  if (error) throw error;
}

/** Records an outfit as worn. The same outfit, if planned, keeps its plan. */
export async function wearOnDay(
  userId: string,
  day: DayKey,
  outfit: OutfitInput,
  existing: OutfitDay | null,
): Promise<OutfitDay> {
  if (existing && piecesKey(existing.pieces) === piecesKey(outfit.pieces)) {
    return existing.status === 'worn' ? existing : markDayWorn(userId, day);
  }
  return putOutfitOnDay(userId, day, 'worn', outfit);
}

/** Undoes "worn": back to the plan if it was planned, otherwise off the calendar. */
export async function undoWorn(userId: string, day: OutfitDay): Promise<OutfitDay | null> {
  if (day.wasPlanned) {
    return updateDay(userId, day.day, { status: 'planned' });
  }
  await removeDay(userId, day.day);
  return null;
}

/** How often a closet garment was worn, and when last. Plans don't count. */
export async function fetchWearStats(userId: string, garmentId: string): Promise<WearStats> {
  const { data, count, error } = await supabase
    .from('outfit_days')
    .select('day', { count: 'exact' })
    .eq('user_id', userId)
    .eq('status', 'worn')
    // A JSON string, because an array would be sent as a Postgres array.
    .contains('pieces', JSON.stringify([{ id: garmentId, source: 'closet' }]))
    .order('day', { ascending: false })
    .limit(1);
  if (error) throw error;
  return { count: count ?? 0, lastDay: data?.[0]?.day ?? null };
}

// ------------------------------------------------------- saved outfits

export async function fetchSavedOutfits(userId: string): Promise<SavedOutfit[]> {
  const { data, error } = await supabase
    .from('saved_outfits')
    .select('*')
    .eq('user_id', userId)
    .eq('hidden', false)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map(asSaved);
}

export async function isOutfitSaved(
  userId: string,
  pieces: readonly DailyOutfitPiece[],
): Promise<boolean> {
  const { data, error } = await supabase
    .from('saved_outfits')
    .select('id')
    .eq('user_id', userId)
    .eq('hidden', false)
    .eq('pieces_key', piecesKey(pieces))
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

/** Saving an outfit that is already saved keeps the first one and its name. */
export async function saveOutfit(
  userId: string,
  source: SavedOutfitSource,
  outfit: OutfitInput,
  name?: string,
): Promise<void> {
  const pieces = storedPieces(outfit.pieces);
  const { error } = await supabase.from('saved_outfits').upsert(
    {
      user_id: userId,
      name: name?.trim().slice(0, MAX_NAME_LENGTH) || defaultOutfitName(pieces),
      pieces,
      pieces_key: piecesKey(pieces),
      occasion: outfit.occasion ?? null,
      source,
      recommendation_id: outfit.recommendationId || null,
      outfit_id: outfit.outfitId || null,
    },
    { onConflict: 'user_id,pieces_key', ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function unsaveOutfit(
  userId: string,
  pieces: readonly DailyOutfitPiece[],
): Promise<void> {
  const { error } = await supabase
    .from('saved_outfits')
    .delete()
    .eq('user_id', userId)
    .eq('pieces_key', piecesKey(pieces));
  if (error) throw error;
}

export async function renameSavedOutfit(
  userId: string,
  id: string,
  name: string,
): Promise<SavedOutfit> {
  const trimmed = name.trim().slice(0, MAX_NAME_LENGTH);
  if (!trimmed) throw new Error('Give the outfit a name.');
  const { data, error } = await supabase
    .from('saved_outfits')
    .update({ name: trimmed })
    .eq('user_id', userId)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return asSaved(data);
}
