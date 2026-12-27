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
};

async function ask<T>(path: string, method: 'GET' | 'POST' | 'PUT', strokes?: CutoutStroke[]): Promise<T> {
  const headers = await authHeader('Sign in to change your closet.');
  let response: Response;
  try {
    response = await fetch(`${nestDevBaseUrl()}/garments/${path}`, {
      method,
      headers: strokes ? { ...headers, 'Content-Type': 'application/json' } : headers,
      body: strokes ? JSON.stringify({ strokes }) : undefined,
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
  return ask<{ cutout: string }>(`${garmentId}/cutout/preview`, 'POST', strokes);
}

/** Replaces the picture in the closet. No strokes: back to the automatic cutout. */
export function saveCutout(garmentId: string, strokes: CutoutStroke[]) {
  return ask<{ garment: ClosetGarment }>(`${garmentId}/cutout`, 'PUT', strokes);
}
