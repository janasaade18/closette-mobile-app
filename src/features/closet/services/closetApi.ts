import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { authHeader } from '@/lib/authHeader';
import { nestDevBaseUrl } from '@/lib/devHost';
import { supabase } from '@/lib/supabase';

import type { GarmentFit } from '../fit';
import type { ClosetGarment } from '../types';
import { colorLabel, readColor, readGarmentColors } from '../utils/colorFamilies';

function nestBaseUrl() {
  return nestDevBaseUrl();
}

function guessName(uri: string) {
  const clean = uri.split('?')[0] ?? uri;
  const leaf = clean.split('/').pop() ?? 'photo.jpg';
  if (/\.(jpe?g|png|webp)$/i.test(leaf)) {
    return leaf;
  }
  return 'photo.jpg';
}

function mimeForName(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

/**
 * What the closet shows. Not everything: a cutout fixed by hand also stores its
 * brush strokes, and downloading those for every piece would slow the closet.
 */
const GARMENT_COLUMNS =
  'id, profile_id, category, subcategory, confidence, color, pattern, texture, fit, bbox, cutout_path, cutout_url, lighting, model_version, type_model_version, created_at, trashed_at';

export async function fetchClosetGarments(profileId: string) {
  const { data, error } = await supabase
    .from('garments')
    .select(GARMENT_COLUMNS)
    .eq('profile_id', profileId)
    .is('trashed_at', null)
    .order('created_at', { ascending: false });

  if (error) {
    throw error;
  }

  return ((data ?? []) as ClosetGarment[]).map((garment) => ({
    ...garment,
    // Pieces saved before color families get theirs here.
    color: readGarmentColors(garment.color),
  }));
}

/** Trashed items, the ones closest to permanent deletion first. */
export async function fetchTrashedGarments(userId: string): Promise<ClosetGarment[]> {
  const { data, error } = await supabase
    .from('garments')
    .select(GARMENT_COLUMNS)
    .eq('profile_id', userId)
    .not('trashed_at', 'is', null)
    .order('trashed_at', { ascending: true });

  if (error) throw error;

  return ((data ?? []) as ClosetGarment[]).map((garment) => ({
    ...garment,
    color: readGarmentColors(garment.color),
  }));
}

export async function saveGarmentFit(garmentId: string, userId: string, fit: GarmentFit): Promise<void> {
  const { data, error } = await supabase
    .from('garments')
    .update({ fit })
    .eq('id', garmentId)
    .eq('profile_id', userId)
    .select('id');
  if (error) throw error;
  if (!data?.length) throw new Error('This piece is no longer in your closet.');
}

export async function trashItems(ids: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('trash_garments', { p_ids: ids });
  if (error) throw error;
  if (ids.length > 0 && data === 0) {
    throw new Error('Could not move this item to Trash. Try again.');
  }
  return data ?? 0;
}

export async function restoreItems(ids: string[]): Promise<number> {
  const { data, error } = await supabase.rpc('restore_garments', { p_ids: ids });
  if (error) throw error;
  if (ids.length > 0 && data === 0) {
    throw new Error('Could not restore this item. It may already have been deleted.');
  }
  return data ?? 0;
}

export type EmptyTrashResult = {
  deleted: unknown;
  refused: unknown;
  errors: unknown;
};

/** Permanently deletes items that are already in Trash, together with their photos. */
export async function deleteItemsPermanently(ids: string[] | 'all'): Promise<EmptyTrashResult> {
  const { data, error } = await supabase.functions.invoke<EmptyTrashResult>('empty-trash', {
    body: ids === 'all' ? { all: true } : { ids },
  });
  if (error) throw error;
  if (!data) throw new Error('Could not delete from Trash. Try again.');
  return data;
}

export async function deleteClosetGarment(garmentId: string, profileId: string) {
  const { data: existing, error: loadError } = await supabase
    .from('garments')
    .select('id, cutout_path')
    .eq('id', garmentId)
    .eq('profile_id', profileId)
    .maybeSingle();

  if (loadError) {
    throw loadError;
  }
  if (!existing) {
    return { deleted: false };
  }

  const { error } = await supabase
    .from('garments')
    .delete()
    .eq('id', garmentId)
    .eq('profile_id', profileId);

  if (error) {
    throw error;
  }

  if (typeof existing.cutout_path === 'string' && existing.cutout_path) {
    await supabase.storage.from('wardrobe-images').remove([existing.cutout_path]);
  }

  return { deleted: true };
}

type SaveResult = {
  status?: string;
  garment?: ClosetGarment;
  /** Retake tips from the cutout: cut_off, busy_background, worn. */
  cutout_warnings?: string[];
  cutout_method?: string | null;
};

type SaveResponse = SaveResult & {
  /** Nest wraps successful responses as { success, data }. */
  data?: SaveResult;
  message?: string;
  error?: string;
};

const CUTOUT_TIPS: Record<string, string> = {
  cut_off: 'Part of the piece was outside the photo. Keep the whole piece in frame for a cleaner cutout.',
  busy_background: 'The background made the edges hard to read. A plain surface that contrasts with the piece works best.',
  worn: 'Pieces laid flat or on a hanger give cleaner cutouts than photos of them being worn.',
};

/** Friendly retake tips for a saved piece, if the cutout could be cleaner. */
export function cutoutTips(response: SaveResponse | null | undefined): string[] {
  const warnings = response?.data?.cutout_warnings ?? response?.cutout_warnings ?? [];
  return warnings.map((warning) => CUTOUT_TIPS[warning]).filter((tip): tip is string => Boolean(tip));
}

/**
 * What the user confirmed on the upload screen. Sent with the save so the
 * server stores these as they are instead of re-detecting them (faster, and
 * the user's edits stick).
 */
export type ConfirmedGarment = {
  category: string;
  subcategory: string;
  confidence?: number | null;
  box?: number[] | null;
  color?: unknown;
  pattern?: { primary: string; confidence?: number } | null;
  texture?: { primary: string; confidence?: number } | null;
  fit?: GarmentFit;
};

/** The server answered with an error, so sending the save again won't help. */
class SaveRejectedError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

/** The photo itself was refused (too dark, or it couldn't be cut out), so a new one is needed. */
export function needsNewPhoto(error: unknown): boolean {
  return error instanceof SaveRejectedError && error.status === 422;
}

type SaveFields = { profileId: string; saveId: string; analysis?: string; photoId?: string };
type AuthHeader = Awaited<ReturnType<typeof authHeader>>;

/** One per photo. Every try to save that photo sends the same id. */
export function newSaveId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16);
    return (char === 'x' ? value : (value % 4) + 8).toString(16);
  });
}

function parseSaveReply(status: number, body: string): SaveResponse {
  let json: SaveResponse;
  try {
    json = JSON.parse(body) as SaveResponse;
  } catch {
    throw new SaveRejectedError(`The server returned an unexpected response (${status}).`);
  }
  if (status < 200 || status >= 300) {
    throw new SaveRejectedError(json.message ?? json.error ?? `Save failed: ${status}`, status);
  }
  return json;
}

async function saveWithUploadAsync(uri: string, fields: SaveFields, headers: AuthHeader) {
  const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
  const result = await FileSystem.uploadAsync(
    `${nestBaseUrl()}/garments/save`,
    fileUri,
    {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: 'file',
      mimeType: mimeForName(guessName(uri)),
      parameters: { ...fields },
      headers,
      // The default (background) session makes iOS resend the upload by itself.
      sessionType: FileSystem.FileSystemSessionType.FOREGROUND,
    },
  );
  return parseSaveReply(result.status, result.body);
}

async function saveWithFetch(uri: string, fields: SaveFields, headers: AuthHeader) {
  const name = guessName(uri);
  const form = new FormData();
  const blob = await (await fetch(uri)).blob();
  form.append('file', blob, name);
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }

  const response = await fetch(`${nestBaseUrl()}/garments/save`, {
    method: 'POST',
    body: form,
    headers,
  });
  return parseSaveReply(response.status, await response.text());
}

/** The server read this photo a moment ago, so only its id is sent. */
async function saveWithPhotoId(fields: SaveFields, headers: AuthHeader) {
  const form = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    form.append(key, value);
  }
  const response = await fetch(`${nestBaseUrl()}/garments/save`, {
    method: 'POST',
    body: form,
    headers,
  });
  return parseSaveReply(response.status, await response.text());
}

/**
 * Saves a piece. If the connection drops, the save is sent once more with the
 * same `saveId`; the server then returns the piece it already saved instead of
 * adding a second copy.
 */
export async function saveGarmentToCloset(
  uri: string,
  profileId: string,
  saveId: string,
  confirmed?: ConfirmedGarment,
  photoId?: string,
) {
  const fields: SaveFields = { profileId, saveId };
  if (confirmed) {
    fields.analysis = JSON.stringify(confirmed);
  }
  const headers = await authHeader('Sign in to save pieces to your closet.');
  if (photoId && confirmed) {
    try {
      return await saveWithPhotoId({ ...fields, photoId }, headers);
    } catch (error) {
      // 410: the server forgot the photo. 400: the server is older than the app.
      // Any other answer is final; no answer at all means try with the photo.
      if (error instanceof SaveRejectedError && error.status !== 410 && error.status !== 400) {
        throw error;
      }
    }
  }
  if (Platform.OS === 'web') {
    return saveWithFetch(uri, fields, headers);
  }
  try {
    return await saveWithUploadAsync(uri, fields, headers);
  } catch (uploadError) {
    if (uploadError instanceof SaveRejectedError) {
      throw uploadError;
    }
    try {
      return await saveWithFetch(uri, fields, headers);
    } catch (fetchError) {
      if (fetchError instanceof SaveRejectedError) {
        throw fetchError;
      }
      const message =
        uploadError instanceof Error ? uploadError.message : String(uploadError);
      if (
        /Network request failed|Failed to fetch|ECONNREFUSED|timed out|timeout|ECONNRESET|reset/i.test(
          message,
        )
      ) {
        throw new Error(
          `Save timed out talking to ${nestBaseUrl()}. Keep Nest (:3000) and the garment classifier (:8090) running on the same Wi‑Fi, then tap Save again. It won't be saved twice.`,
        );
      }
      throw uploadError instanceof Error ? uploadError : new Error(message);
    }
  }
}

export function garmentDisplayName(garment: ClosetGarment) {
  const raw = garment.subcategory ?? garment.category ?? 'Garment';
  return raw
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function garmentColorHex(garment: ClosetGarment) {
  return garment.color?.primary?.hex ?? '#1B3A5F';
}

export function garmentColorName(garment: ClosetGarment) {
  return garment.color?.primary?.name ?? 'Color';
}

/** "Green · Lime", for showing; `garmentColorName` is the shade alone. */
export function garmentColorLabel(garment: ClosetGarment) {
  const color = readColor(garment.color?.primary);
  return color ? colorLabel(color) : 'Color';
}

export function garmentCategoryLabel(garment: ClosetGarment) {
  const raw = garment.category ?? 'piece';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}
