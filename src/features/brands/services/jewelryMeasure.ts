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

export async function detectNecklaceMeasurements(
  imageUri: string,
): Promise<JewelryMeasureResponse> {
  const form = new FormData();
  form.append('image', {
    uri: imageUri,
    name: 'jewelry.jpg',
    type: 'image/jpeg',
  } as unknown as Blob);
  form.append('kind', 'necklace');

  const url = `${nestDevBaseUrl()}/jewelry/measure`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      body: form,
      signal: controller.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/aborted|AbortError/i.test(message)) {
      throw new Error(
        `Jewelry measure timed out at ${url}. Keep Nest (:3000) running on this Wi‑Fi.`,
      );
    }
    if (/Network request failed|Failed to fetch|ECONNREFUSED/i.test(message)) {
      throw new Error(
        `Cannot reach Nest at ${url}. Start Nest and check EXPO_PUBLIC_API_URL / same Wi‑Fi.`,
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }

  const json = (await response.json().catch(() => ({}))) as
    | JewelryMeasureResponse
    | { data?: JewelryMeasureResponse; message?: string | string[] };

  if (!response.ok) {
    const detail =
      typeof json === 'object' && json && 'message' in json
        ? Array.isArray(json.message)
          ? json.message.join(', ')
          : String(json.message ?? response.status)
        : `HTTP ${response.status}`;
    throw new Error(detail);
  }

  // Nest ResponseInterceptor wraps payloads as { success, data, timestamp }.
  const payload =
    typeof json === 'object' && json && 'data' in json && json.data
      ? json.data
      : (json as JewelryMeasureResponse);
  return payload;
}
