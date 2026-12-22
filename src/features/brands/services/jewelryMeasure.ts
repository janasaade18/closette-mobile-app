import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { authHeader } from '@/lib/authHeader';
import { nestDevBaseUrl } from '@/lib/devHost';

export type JewelryMeasureResponse = {
  kind: 'necklace';
  necklace_length_mm: number | null;
  necklace_width_mm: number | null;
  pendant_diameter_mm: number | null;
  confidence: number | null;
  model_version: string;
  notes: string;
  status: 'detected' | 'failed';
};

type NestEnvelope = {
  success?: boolean;
  data?: JewelryMeasureResponse;
  message?: string | string[];
};

function guessName(uri: string) {
  const clean = uri.split('?')[0] ?? uri;
  const leaf = clean.split('/').pop() ?? 'jewelry.jpg';
  if (/\.(jpe?g|png|webp|heic|heif)$/i.test(leaf)) {
    return leaf.replace(/\.(heic|heif)$/i, '.jpg');
  }
  return 'jewelry.jpg';
}

function mimeForName(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/jpeg';
}

function unwrapPayload(json: unknown): JewelryMeasureResponse {
  if (
    json &&
    typeof json === 'object' &&
    'data' in json &&
    (json as NestEnvelope).data
  ) {
    return (json as NestEnvelope).data as JewelryMeasureResponse;
  }
  return json as JewelryMeasureResponse;
}

function errorDetail(json: NestEnvelope, status: number) {
  if (typeof json.message === 'string') return json.message;
  if (Array.isArray(json.message)) return json.message.join(', ');
  return `HTTP ${status}`;
}

export function confidenceBandLabel(confidence: number | null): string {
  if (confidence == null || !Number.isFinite(confidence)) {
    return 'No confidence score — treat as uncertain.';
  }
  if (confidence >= 0.75) {
    return 'High confidence: structure looked clear. Still an AI estimate — review before saving.';
  }
  if (confidence >= 0.45) {
    return 'Medium confidence: measurements are estimates and should be reviewed.';
  }
  return 'Low confidence: image-based estimation is uncertain; manual review is recommended.';
}

function networkHint(error: unknown, url: string) {
  const message = error instanceof Error ? error.message : String(error);
  if (/unsupported FormDataPart/i.test(message)) {
    return 'Photo upload failed on this device build. Reload the app and try again.';
  }
  if (/aborted|AbortError/i.test(message)) {
    return `Jewelry measure timed out at ${url}. Keep Nest (:3000) running on this Wi‑Fi.`;
  }
  if (/Network request failed|Failed to fetch|ECONNREFUSED/i.test(message)) {
    return `Cannot reach Nest at ${url}. Start Nest and check EXPO_PUBLIC_API_URL / same Wi‑Fi.`;
  }
  return message;
}

type AuthHeader = Awaited<ReturnType<typeof authHeader>>;

async function measureWithUploadAsync(uri: string, url: string, headers: AuthHeader) {
  // Keep content:// / ph:// / https:// as-is; only bare paths need file://.
  const fileUri = /^[a-z][a-z0-9+.-]*:/i.test(uri) ? uri : `file://${uri}`;
  const result = await FileSystem.uploadAsync(url, fileUri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.MULTIPART,
    fieldName: 'image',
    mimeType: mimeForName(guessName(uri)),
    parameters: { kind: 'necklace' },
    headers,
  });
  const json = JSON.parse(result.body) as NestEnvelope & JewelryMeasureResponse;
  if (result.status < 200 || result.status >= 300) {
    throw new Error(errorDetail(json, result.status));
  }
  return unwrapPayload(json);
}

async function measureWithFetch(uri: string, url: string, headers: AuthHeader) {
  const name = guessName(uri);
  const form = new FormData();
  // Real Blob — RN { uri, name, type } throws "unsupported FormDataPart" on Expo Go.
  const blob = await (await fetch(uri)).blob();
  form.append('image', blob, name);
  form.append('kind', 'necklace');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      body: form,
      headers,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }

  const json = (await response.json().catch(() => ({}))) as NestEnvelope &
    JewelryMeasureResponse;
  if (!response.ok) {
    throw new Error(errorDetail(json, response.status));
  }
  return unwrapPayload(json);
}

export async function detectNecklaceMeasurements(
  imageUri: string,
): Promise<JewelryMeasureResponse> {
  const url = `${nestDevBaseUrl()}/jewelry/measure`;
  const headers = await authHeader('Sign in to measure a necklace.');

  if (Platform.OS === 'web') {
    try {
      return await measureWithFetch(imageUri, url, headers);
    } catch (error) {
      throw new Error(networkHint(error, url));
    }
  }

  try {
    return await measureWithUploadAsync(imageUri, url, headers);
  } catch (uploadError) {
    try {
      return await measureWithFetch(imageUri, url, headers);
    } catch (fetchError) {
      throw new Error(networkHint(uploadError ?? fetchError, url));
    }
  }
}
