import type { ClosetGarment } from '@/features/closet/types';
import { authHeader } from '@/lib/authHeader';
import { nestDevBaseUrl } from '@/lib/devHost';

import type { CutoutStroke } from '../utils/strokes';

export type OpenCutout = {
  width: number;
  height: number;
  /** The photo the piece was cut from. Null for pieces saved before photos were kept. */
  photo: string | null;
  cutout: string;
  strokes: CutoutStroke[];
  /** How large it shows on outfits. Missing when the server is older than the app. */
  zoom?: number;
};

type Change = { strokes: CutoutStroke[]; cropped?: true; zoom?: number };

async function ask<T>(path: string, method: 'GET' | 'POST' | 'PUT', change?: Change): Promise<T> {
  const headers = await authHeader('Sign in to change your closet.');
  let response: Response;
  try {
    response = await fetch(`${nestDevBaseUrl()}/garments/${path}`, {
      method,
      headers: change ? { ...headers, 'Content-Type': 'application/json' } : headers,
      body: change ? JSON.stringify(change) : undefined,
    });
  } catch {
    throw new Error('Closette can’t be reached. Check your connection and try again.');
  }
  const json = (await response.json().catch(() => null)) as { data?: T; message?: string } | null;
  if (!response.ok || !json) {
    throw new Error(json?.message ?? `Something went wrong (${response.status}). Try again.`);
  }
  return json.data ?? (json as T);
}

export function openCutout(garmentId: string) {
  return ask<OpenCutout>(`${garmentId}/cutout`, 'GET');
}

/** The cutout with these strokes. Saves nothing. */
export function previewCutout(garmentId: string, strokes: CutoutStroke[]) {
  return ask<{ cutout: string }>(`${garmentId}/cutout/preview`, 'POST', { strokes });
}

/** The same, cropped the way the closet shows it. */
export function previewOnOutfit(garmentId: string, strokes: CutoutStroke[]) {
  return ask<{ cutout: string }>(`${garmentId}/cutout/preview`, 'POST', { strokes, cropped: true });
}

/** Replaces the picture in the closet. No strokes: back to the automatic cutout. */
export function saveCutout(garmentId: string, strokes: CutoutStroke[], zoom: number) {
  return ask<{ garment: ClosetGarment }>(`${garmentId}/cutout`, 'PUT', { strokes, zoom });
}
