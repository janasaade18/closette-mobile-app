import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { nestDevBaseUrl, resolveDevHost } from '@/lib/devHost';

const USE_NEST = process.env.EXPO_PUBLIC_GARMENT_VIA_NEST === '1';

function nestBaseUrl() {
  return nestDevBaseUrl();
}

function mlBaseUrl() {
  const override = process.env.EXPO_PUBLIC_GARMENT_API_URL?.trim();
  if (override) {
    // Prefer live Expo host so garment ML tracks Wi‑Fi IP changes too.
    const host = resolveDevHost();
    if (host !== '127.0.0.1' && host !== '10.0.2.2') {
      return `http://${host}:8090`;
    }
    return override.replace(/\/$/, '');
  }
  return `http://${resolveDevHost()}:8090`;
}

export type GarmentClassifyStatus =
  | 'success'
  | 'review'
  | 'unclear'
  | 'error';

export type GarmentAlternative = {
  category: string;
  subcategory: string;
  confidence: number;
};

export type GarmentClassifyResult = {
  status: GarmentClassifyStatus;
  category: string | null;
  subcategory: string | null;
  confidence: number | null;
  bbox: number[] | null;
  reason: string | null;
  alternatives: GarmentAlternative[] | null;
  latency_ms?: number;
  model_version: string;
  models?: {
    classifier?: string;
    classifier_id?: string;
    segmenter?: string | null;
    taxonomy_version?: number;
  };
  error?: string;
  message?: string;
};

export type GarmentCorrectionInput = {
  image_id: string;
  predicted_category: string | null;
  predicted_subcategory: string | null;
  corrected_category: string;
  corrected_subcategory: string;
  confidence: number | null;
  model_version: string;
  predicted_pattern?: string | null;
  corrected_pattern?: string | null;
  predicted_texture?: string | null;
  corrected_texture?: string | null;
  predicted_color?: string | null;
  corrected_color?: string | null;
};

export type GarmentTaxonomyGroup = {
  id: string;
  name: string;
  types: string[];
};

export type GarmentTaxonomy = {
  version: number;
  groups: GarmentTaxonomyGroup[];
};

export const PATTERN_OPTIONS = [
  'solid',
  'striped',
  'checked',
  'plaid',
  'polka_dot',
  'floral',
  'graphic_print',
  'abstract_print',
  'camouflage',
  'animal_print',
  'color_block',
  'other',
] as const;

export const TEXTURE_OPTIONS = [
  'denim',
  'cotton',
  'leather',
  'fur',
  'knit',
  'chiffon',
  'silk',
  'other',
] as const;

export type GarmentColorSwatch = {
  /** The shade: "lime". */
  name: string;
  /** The family: "green". Missing when the ML service is an older version. */
  family?: string;
  hex: string;
  proportion: number;
};

export type GarmentAppearanceGarment = {
  group: string | null;
  type: string | null;
  confidence: number | null;
  box: number[] | null;
  color: {
    primary: GarmentColorSwatch;
    secondary?: GarmentColorSwatch[];
    is_multicolor?: boolean;
  } | null;
  pattern: { primary: string; confidence: number };
  texture: { primary: string; confidence: number };
};

export type GarmentAppearanceResult = {
  status: 'success' | 'failed';
  garments: GarmentAppearanceGarment[];
  model_version: string;
  error?: string;
  message?: string;
};

export type GarmentLightingSeverity = 'good' | 'warn' | 'fail';

export type GarmentLightingResult = {
  ok: boolean;
  score: number;
  issues: string[];
  guidance: string;
  metrics?: Record<string, number>;
  severity?: GarmentLightingSeverity;
  warnings?: string[];
  blocking?: string[];
};

export function lightingSeverity(
  result: GarmentLightingResult,
): GarmentLightingSeverity {
  if (result.severity) {
    return result.severity;
  }
  return result.ok ? 'good' : 'fail';
}

function classifyUrl(includeMask: boolean) {
  if (USE_NEST) {
    const query = includeMask ? '' : '?include_mask=false';
    return `${nestBaseUrl()}/garments/classify${query}`;
  }
  const query = includeMask ? 'include_mask=true' : 'include_mask=false';
  return `${mlBaseUrl()}/v1/garments/classify?${query}`;
}

function correctionsUrl() {
  return USE_NEST
    ? `${nestBaseUrl()}/garments/corrections`
    : `${mlBaseUrl()}/v1/garments/corrections`;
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

type NestEnvelope = {
  success?: boolean;
  data?: GarmentClassifyResult;
  message?: string;
  error?: string;
};

function unwrapClassifyPayload(json: unknown): GarmentClassifyResult {
  if (
    json &&
    typeof json === 'object' &&
    'data' in json &&
    (json as NestEnvelope).data &&
    typeof (json as NestEnvelope).data === 'object' &&
    'status' in ((json as NestEnvelope).data as object)
  ) {
    return (json as NestEnvelope).data as GarmentClassifyResult;
  }
  return json as GarmentClassifyResult;
}

async function parseBody(response: Response): Promise<GarmentClassifyResult> {
  const json = (await response.json()) as GarmentClassifyResult & NestEnvelope;
  if (!response.ok) {
    throw new Error(json.message ?? json.error ?? `Request failed: ${response.status}`);
  }
  return unwrapClassifyPayload(json);
}

function networkHint(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (/unsupported FormDataPart/i.test(message)) {
    return 'Photo upload failed on this device build. Reload the app and try again.';
  }
  if (
    /Network request failed|Failed to fetch|timed out|ECONNREFUSED|Could not connect/i.test(
      message,
    )
  ) {
    return `Cannot reach the classifier at ${mlBaseUrl()}. On campus Wi‑Fi, phones often cannot talk to laptops — use a phone hotspot, or USB with adb reverse to 127.0.0.1.`;
  }
  return message;
}

async function classifyWithFetch(uri: string, includeMask: boolean) {
  const name = guessName(uri);
  const form = new FormData();
  const field = USE_NEST ? 'file' : 'image';
  // Always append a real Blob. RN FormData { uri, name, type } throws
  // "unsupported FormDataPart" on current Expo Go builds.
  const blob = await (await fetch(uri)).blob();
  form.append(field, blob, name);

  const response = await fetch(classifyUrl(includeMask), {
    method: 'POST',
    body: form,
  });
  return parseBody(response);
}

async function classifyWithUploadAsync(uri: string, includeMask: boolean) {
  const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
  const result = await FileSystem.uploadAsync(classifyUrl(includeMask), fileUri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.MULTIPART,
    fieldName: USE_NEST ? 'file' : 'image',
    mimeType: mimeForName(guessName(uri)),
  });
  const json = JSON.parse(result.body) as GarmentClassifyResult & NestEnvelope;
  if (result.status < 200 || result.status >= 300) {
    throw new Error(json.message ?? json.error ?? `Request failed: ${result.status}`);
  }
  return unwrapClassifyPayload(json);
}

export async function classifyGarment(
  uri: string,
  options?: { includeMask?: boolean },
): Promise<GarmentClassifyResult> {
  const includeMask = options?.includeMask ?? false;
  if (Platform.OS === 'web') {
    return classifyWithFetch(uri, includeMask);
  }
  try {
    return await classifyWithUploadAsync(uri, includeMask);
  } catch (uploadError) {
    try {
      return await classifyWithFetch(uri, includeMask);
    } catch (fetchError) {
      throw new Error(networkHint(uploadError ?? fetchError));
    }
  }
}

/** Type plus lighting and appearance, from one request. */
export type GarmentAnalyzeResult = GarmentClassifyResult & {
  lighting: GarmentLightingResult;
  appearance: GarmentAppearanceResult;
  timing_ms?: { type: number; look?: number; total: number };
  /** Saving sends this instead of the photo. Missing when the server is older. */
  photo_id?: string;
  /** [width, height] of the photo as the server read it; `bbox` is in these pixels. */
  image_size?: [number, number];
};

/** The photo is too badly lit to read. `lighting` says why. */
export class GarmentBadLightingError extends Error {
  readonly lighting: GarmentLightingResult;

  constructor(message: string, lighting: GarmentLightingResult) {
    super(message);
    this.name = 'GarmentBadLightingError';
    this.lighting = lighting;
  }
}

function analyzeUrl() {
  return `${mlBaseUrl()}/v1/garments/analyze`;
}

async function postAnalyze(uri: string): Promise<{ status: number; body: string }> {
  if (Platform.OS !== 'web') {
    try {
      const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
      const result = await FileSystem.uploadAsync(analyzeUrl(), fileUri, {
        httpMethod: 'POST',
        uploadType: FileSystem.FileSystemUploadType.MULTIPART,
        fieldName: 'image',
        mimeType: mimeForName(guessName(uri)),
      });
      return { status: result.status, body: result.body };
    } catch {
      // Fall through to fetch, as classifyGarment does.
    }
  }
  const form = new FormData();
  // A real Blob: RN FormData { uri, name, type } throws on current Expo Go builds.
  const blob = await (await fetch(uri)).blob();
  form.append('image', blob, guessName(uri));
  const response = await fetch(analyzeUrl(), { method: 'POST', body: form });
  return { status: response.status, body: await response.text() };
}

/**
 * Lighting, type, color, pattern and texture in one request to the garment
 * ML service. Throws GarmentBadLightingError when the photo needs a retake.
 */
export async function analyzeGarmentPhoto(uri: string): Promise<GarmentAnalyzeResult> {
  let reply: { status: number; body: string };
  try {
    reply = await postAnalyze(uri);
  } catch (error) {
    throw new Error(networkHint(error));
  }
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(reply.body) as Record<string, unknown>;
  } catch {
    throw new Error(`The garment service returned an unexpected response (${reply.status}).`);
  }
  if (reply.status === 422 && json.error === 'bad_lighting' && json.lighting) {
    throw new GarmentBadLightingError(
      typeof json.message === 'string' ? json.message : 'Retake the photo in better light.',
      json.lighting as GarmentLightingResult,
    );
  }
  if (reply.status < 200 || reply.status >= 300) {
    const message = typeof json.message === 'string' ? json.message : null;
    const error = typeof json.error === 'string' ? json.error : null;
    throw new Error(message ?? error ?? `Request failed: ${reply.status}`);
  }
  return json as unknown as GarmentAnalyzeResult;
}

export async function submitGarmentCorrection(
  body: GarmentCorrectionInput,
): Promise<{ ok: boolean }> {
  const response = await fetch(correctionsUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as {
    ok?: boolean;
    success?: boolean;
    data?: { ok?: boolean };
    message?: string;
    error?: string;
    detail?: { message?: string } | string;
  };
  if (!response.ok) {
    const detail =
      typeof json.detail === 'string'
        ? json.detail
        : json.detail && typeof json.detail === 'object'
          ? json.detail.message
          : undefined;
    throw new Error(
      json.message ?? json.error ?? detail ?? `Correction failed: ${response.status}`,
    );
  }
  return { ok: Boolean(json.ok ?? json.success ?? json.data ?? true) };
}

export async function fetchGarmentTaxonomy(): Promise<GarmentTaxonomy> {
  const urls = [
    `${nestBaseUrl()}/garments/taxonomy`,
    `${mlBaseUrl()}/v1/garments/taxonomy`,
  ];
  let lastError: unknown;
  for (const url of urls) {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        continue;
      }
      const json = (await response.json()) as GarmentTaxonomy & {
        data?: GarmentTaxonomy;
      };
      const payload = json.data ?? json;
      if (payload?.groups?.length) {
        return payload;
      }
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error('Could not load garment taxonomy');
}

function appearanceUrl() {
  return `${nestBaseUrl()}/garments/appearance`;
}

function unwrapAppearancePayload(json: unknown): GarmentAppearanceResult {
  if (
    json &&
    typeof json === 'object' &&
    'data' in json &&
    (json as { data?: GarmentAppearanceResult }).data &&
    typeof (json as { data: GarmentAppearanceResult }).data === 'object' &&
    'status' in (json as { data: GarmentAppearanceResult }).data
  ) {
    return (json as { data: GarmentAppearanceResult }).data;
  }
  return json as GarmentAppearanceResult;
}

function classificationPayload(
  classification?: {
    type: string | null;
    group?: string | null;
    confidence: number | null;
    box: number[] | null;
  },
) {
  if (!classification?.box || !classification.type) {
    return null;
  }
  return JSON.stringify({
    type: classification.type,
    group: classification.group ?? null,
    confidence: classification.confidence,
    box: classification.box,
  });
}

async function appearanceWithUploadAsync(
  uri: string,
  classificationJson: string | null,
) {
  const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
  const result = await FileSystem.uploadAsync(appearanceUrl(), fileUri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.MULTIPART,
    fieldName: 'file',
    mimeType: mimeForName(guessName(uri)),
    parameters: classificationJson
      ? { classification: classificationJson }
      : undefined,
  });
  const json = JSON.parse(result.body) as GarmentAppearanceResult & {
    message?: string;
    error?: string;
  };
  if (result.status < 200 || result.status >= 300) {
    throw new Error(
      json.message ?? json.error ?? `Appearance failed: ${result.status}`,
    );
  }
  return unwrapAppearancePayload(json);
}

async function appearanceWithFetch(
  uri: string,
  classificationJson: string | null,
) {
  const name = guessName(uri);
  const form = new FormData();
  const blob = await (await fetch(uri)).blob();
  form.append('file', blob, name);
  if (classificationJson) {
    form.append('classification', classificationJson);
  }
  const response = await fetch(appearanceUrl(), {
    method: 'POST',
    body: form,
  });
  const json = await response.json();
  if (!response.ok) {
    const failed = json as { message?: string; error?: string };
    throw new Error(
      failed.message ?? failed.error ?? `Appearance failed: ${response.status}`,
    );
  }
  return unwrapAppearancePayload(json);
}

function lightingUrl() {
  return `${nestBaseUrl()}/garments/lighting-check`;
}

function lightingUnreachable() {
  return `Cannot reach the Closette API at ${nestBaseUrl()} to check lighting. Keep Nest running on :3000.`;
}

function unwrapLightingPayload(json: unknown): GarmentLightingResult {
  const record =
    json && typeof json === 'object'
      ? (json as { data?: unknown; message?: string; error?: string })
      : null;
  const payload =
    record?.data && typeof record.data === 'object' ? record.data : json;
  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof (payload as { ok?: unknown }).ok !== 'boolean'
  ) {
    throw new Error('Lighting check returned an unexpected response.');
  }
  return payload as GarmentLightingResult;
}

function lightingHttpError(json: { message?: unknown; error?: unknown }, status: number) {
  const message = typeof json.message === 'string' ? json.message : null;
  const error = typeof json.error === 'string' ? json.error : null;
  return new Error(message ?? error ?? `Request failed: ${status}`);
}

async function lightingWithUploadAsync(uri: string) {
  const fileUri = uri.startsWith('file://') ? uri : `file://${uri}`;
  const result = await FileSystem.uploadAsync(lightingUrl(), fileUri, {
    httpMethod: 'POST',
    uploadType: FileSystem.FileSystemUploadType.MULTIPART,
    fieldName: 'file',
    mimeType: mimeForName(guessName(uri)),
  }).catch(() => {
    throw new Error(lightingUnreachable());
  });
  let json: { message?: unknown; error?: unknown };
  try {
    json = JSON.parse(result.body) as { message?: unknown; error?: unknown };
  } catch {
    throw new Error(lightingUnreachable());
  }
  if (result.status < 200 || result.status >= 300) {
    throw lightingHttpError(json, result.status);
  }
  return unwrapLightingPayload(json);
}

async function lightingWithFetch(uri: string) {
  const name = guessName(uri);
  const form = new FormData();
  let response: Response;
  try {
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, name);
    response = await fetch(lightingUrl(), {
      method: 'POST',
      body: form,
    });
  } catch {
    throw new Error(lightingUnreachable());
  }
  let json: { message?: unknown; error?: unknown };
  try {
    json = (await response.json()) as { message?: unknown; error?: unknown };
  } catch {
    throw new Error(lightingUnreachable());
  }
  if (!response.ok) {
    throw lightingHttpError(json, response.status);
  }
  return unwrapLightingPayload(json);
}

export async function checkGarmentLighting(uri: string): Promise<GarmentLightingResult> {
  if (Platform.OS === 'web') {
    return lightingWithFetch(uri);
  }
  try {
    return await lightingWithUploadAsync(uri);
  } catch {
    return lightingWithFetch(uri);
  }
}

export async function analyzeGarmentAppearance(
  uri: string,
  classification?: {
    type: string | null;
    group?: string | null;
    confidence: number | null;
    box: number[] | null;
  },
): Promise<GarmentAppearanceResult> {
  const classificationJson = classificationPayload(classification);
  if (Platform.OS === 'web') {
    return appearanceWithFetch(uri, classificationJson);
  }
  try {
    return await appearanceWithUploadAsync(uri, classificationJson);
  } catch {
    // Fallback: read the file as a Blob (avoids RN FormData { uri, name, type }).
    return appearanceWithFetch(uri, classificationJson);
  }
}

export function displayName(id: string | null | undefined) {
  const trimmed = id?.trim();
  if (!trimmed || trimmed.toLowerCase() === 'unknown') return 'Garment';
  return trimmed
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function statusCopy(result: GarmentClassifyResult) {
  if (result.status === 'success') {
    return 'Closette is confident about this piece.';
  }
  if (result.status === 'review') {
    if (result.reason === 'ambiguous_pair') {
      return 'Two close labels. Confirm the right one.';
    }
    if (result.reason === 'localization_disagrees') {
      return 'Check that this is right.';
    }
    if (result.reason === 'low_confidence') {
      return 'Low confidence. Please confirm or correct.';
    }
    return 'Please confirm this guess.';
  }
  if (result.status === 'unclear') {
    return refusalCopy(result).title;
  }
  return result.message ?? 'Something went wrong.';
}

export type Refusal = {
  title: string;
  body: string;
  /** False when Closette really doesn't keep such a thing. */
  canNameIt: boolean;
};

/** What is wrong with the light. It isn't always darkness. */
export function badLightTitle(lighting: Pick<GarmentLightingResult, 'blocking' | 'issues'>): string {
  const problem = lighting.blocking?.[0] ?? lighting.issues[0];
  return problem === 'too_bright' || problem === 'highlight_clip'
    ? 'It’s too bright to read'
    : 'It’s too dark to read';
}

/** Why nothing was read from a photo, and what to do about it. */
export function refusalCopy(result: Pick<GarmentClassifyResult, 'reason'>): Refusal {
  switch (result.reason) {
    case 'not_supported':
      return {
        title: 'Closette doesn’t add rings',
        body: 'Necklaces and earrings work.',
        canNameIt: false,
      };
    case 'not_clothing':
      return {
        title: 'Haha, very funny',
        body: 'There’s no garment in this photo. Show Closette one piece of clothing, a pair of shoes, a bag or jewelry.',
        canNameIt: true,
      };
    case 'low_confidence':
      return {
        title: 'Closette can’t tell what this is',
        body: 'Lay the piece flat on a plain surface, get all of it in the photo and try again.',
        canNameIt: true,
      };
    default:
      return {
        title: 'No clothing found in this photo',
        body: 'Lay one piece flat on a plain surface, get all of it in the photo and try again.',
        canNameIt: true,
      };
  }
}
