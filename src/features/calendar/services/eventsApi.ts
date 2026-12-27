import type { CalendarEventRow } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

import { isDayKey, type DayKey } from '../dates';
import { cleanEventTitle } from '../events';
import type { CalendarEvent, EventInput } from '../types';

/** Every call names the user as well; row level security is what enforces it. */

function asEvent(row: CalendarEventRow): CalendarEvent {
  return {
    id: row.id,
    day: row.day,
    title: row.title,
    important: row.important,
    createdAt: row.created_at,
  };
}

function eventFields({ day, title, important }: EventInput) {
  const cleaned = cleanEventTitle(title);
  if (!cleaned) throw new Error('Give the event a title.');
  if (!isDayKey(day)) throw new Error('That date is not valid.');
  return { day, title: cleaned, important };
}

export async function fetchEvents(
  userId: string,
  first: DayKey,
  last: DayKey,
): Promise<CalendarEvent[]> {
  const { data, error } = await supabase
    .from('calendar_events')
    .select('*')
    .eq('user_id', userId)
    .gte('day', first)
    .lte('day', last)
    .order('day', { ascending: true });
  if (error) throw error;
  return (data ?? []).map(asEvent);
}

export async function addEvent(userId: string, input: EventInput): Promise<CalendarEvent> {
  const { data, error } = await supabase
    .from('calendar_events')
    .insert({ user_id: userId, ...eventFields(input) })
    .select('*')
    .single();
  if (error) throw error;
  return asEvent(data);
}

export async function updateEvent(
  userId: string,
  id: string,
  input: EventInput,
): Promise<CalendarEvent> {
  const { data, error } = await supabase
    .from('calendar_events')
    .update(eventFields(input))
    .eq('user_id', userId)
    .eq('id', id)
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('This event was already deleted.');
  return asEvent(data);
}

export async function deleteEvent(userId: string, id: string): Promise<void> {
  const { error } = await supabase
    .from('calendar_events')
    .delete()
    .eq('user_id', userId)
    .eq('id', id);
  if (error) throw error;
}

/** Everything the evening-before reminders need for these days. */
export async function fetchReminderDays(
  userId: string,
  first: DayKey,
  last: DayKey,
): Promise<{ events: CalendarEvent[]; outfitDays: Set<DayKey> }> {
  const [events, outfits] = await Promise.all([
    fetchEvents(userId, first, last),
    supabase
      .from('outfit_days')
      .select('day')
      .eq('user_id', userId)
      .eq('hidden', false)
      .gte('day', first)
      .lte('day', last),
  ]);
  if (outfits.error) throw outfits.error;
  return { events, outfitDays: new Set((outfits.data ?? []).map((row) => row.day)) };
}
