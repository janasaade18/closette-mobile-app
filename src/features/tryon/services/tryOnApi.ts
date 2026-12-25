import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { authHeader } from '@/lib/authHeader';
import { nestDevBaseUrl } from '@/lib/devHost';

import type { TryOnExtra, TryOnJob, TryOnPhoto, TryOnSelection } from '../types';

type Envelope<T> = {
  success?: boolean;
  data?: T;
  code?: string;
  message?: string;
  canOverride?: boolean;
  errors?: string[];
};

const SIGN_IN = 'Sign in to use See it on me.';

export class TryOnPhotoCheckError extends Error {
  readonly status = 422;
  readonly code: string;
  readonly canOverride: boolean;

  constructor(input: { code?: string; message: string; canOverride?: boolean }) {
    super(input.message);
    this.name = 'TryOnPhotoCheckError';
    this.code = input.code ?? 'photo_check_failed';
    this.canOverride = Boolean(input.canOverride);
  }
}

function networkError(error: unknown): Error {
  if (error instanceof TryOnPhotoCheckError) return error;
  const message = error instanceof Error ? error.message : String(error);
  if (/Network request failed|Failed to fetch|ECONNREFUSED|timed out/i.test(message)) {
    return new Error(`Can't reach the Closette server at ${nestDevBaseUrl()}. Check that it's running.`);
  }
  return error instanceof Error ? error : new Error(message);
}

function parsePhotoCheckError(status: number, body: Envelope<Record<string, unknown>> | null): TryOnPhotoCheckError | null {
  if (status !== 422) return null;
  const payload = (body?.data && typeof body.data === 'object' ? body.data : body) as
    | { code?: unknown; message?: unknown; canOverride?: unknown }
    | null;
  const code = typeof payload?.code === 'string' ? payload.code : typeof body?.code === 'string' ? body.code : 'photo_check_failed';
  const message =
    typeof payload?.message === 'string' && payload.message.trim()
      ? payload.message.trim()
      : typeof body?.message === 'string' && body.message.trim()
        ? body.message.trim()
        : 'Please try a different photo.';
  const canOverride = Boolean(payload?.canOverride ?? body?.canOverride);
  return new TryOnPhotoCheckError({ code, message, canOverride });
}

function unwrap<T>(status: number, body: Envelope<T> | null): T {
  if (status === 204) {
    return undefined as T;
  }
  if (status < 200 || status >= 300 || body?.success === false) {
    throw new Error(body?.message || `The server answered ${status}.`);
  }
  if (body && typeof body === 'object' && 'data' in body) {
    return body.data as T;
  }
  return body as T;
}

function unwrapPhotoResponse(status: number, body: Envelope<TryOnPhoto> | null): TryOnPhoto {
  const checkError = parsePhotoCheckError(status, body as Envelope<Record<string, unknown>> | null);
  if (checkError) throw checkError;
  const photo = unwrap<TryOnPhoto>(status, body);
  if (photo && !photo.message && typeof body?.message === 'string' && body.message.trim()) {
    return { ...photo, message: body.message.trim() };
  }
  return photo;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const auth = await authHeader(SIGN_IN);
  let response: Response;
  try {
    response = await fetch(`${nestDevBaseUrl()}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...auth,
        ...(init.headers ?? {}),
      },
    });
  } catch (error) {
    throw networkError(error);
  }
  if (response.status === 204) {
    return undefined as T;
  }
  let body: Envelope<T> | null = null;
  try {
    body = (await response.json()) as Envelope<T>;
  } catch {
    body = null;
  }
  return unwrap(response.status, body);
}

export function fetchTryOnPhoto() {
  return request<TryOnPhoto>('/tryon/photo');
}

export async function uploadTryOnPhoto(
  uri: string,
  options?: { useAnyway?: boolean },
): Promise<TryOnPhoto> {
  const lower = uri.split('?')[0]?.toLowerCase() ?? '';
  const mimeType = lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
  const useAnyway = Boolean(options?.useAnyway);

  if (Platform.OS === 'web') {
    const auth = await authHeader(SIGN_IN);
    const form = new FormData();
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, `photo.${mimeType.split('/')[1]}`);
    if (useAnyway) {
      form.append('useAnyway', 'true');
    }
    let response: Response;
    try {
      response = await fetch(`${nestDevBaseUrl()}/tryon/photo`, {
        method: 'POST',
        body: form,
        headers: {
          Accept: 'application/json',
          ...auth,
        },
      });
    } catch (error) {
      throw networkError(error);
    }
    let body: Envelope<TryOnPhoto> | null = null;
    try {
      body = (await response.json()) as Envelope<TryOnPhoto>;
    } catch {
      body = null;
    }
    return unwrapPhotoResponse(response.status, body);
  }

  const auth = await authHeader(SIGN_IN);
  try {
    const result = await FileSystem.uploadAsync(`${nestDevBaseUrl()}/tryon/photo`, uri, {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: 'file',
      mimeType,
      headers: auth,
      ...(useAnyway ? { parameters: { useAnyway: 'true' } } : {}),
    });
    let body: Envelope<TryOnPhoto> | null = null;
    try {
      body = JSON.parse(result.body) as Envelope<TryOnPhoto>;
    } catch {
      body = null;
    }
    return unwrapPhotoResponse(result.status, body);
  } catch (error) {
    throw networkError(error);
  }
}

export function deleteTryOnPhoto() {
  return request<TryOnPhoto>('/tryon/photo', { method: 'DELETE' });
}

export function createTryOnJob(pieces: TryOnSelection[], extras: TryOnExtra[] = []) {
  return request<TryOnJob>('/tryon/jobs', {
    method: 'POST',
    body: JSON.stringify({
      pieces: pieces.map((piece) => ({ source: piece.source, id: piece.id })),
      ...(extras.length
        ? { extras: extras.map((extra) => ({ source: extra.source, id: extra.id })) }
        : {}),
    }),
  });
}

export function fetchTryOnJob(jobId: string) {
  return request<TryOnJob>(`/tryon/jobs/${jobId}`);
}

export function fetchTryOnGallery() {
  return request<TryOnJob[]>('/tryon/jobs');
}

export function deleteTryOnJob(jobId: string): Promise<void> {
  return request<void>(`/tryon/jobs/${jobId}`, { method: 'DELETE' });
}

export function deleteAllTryOnJobs(): Promise<{ deleted: number }> {
  return request<{ deleted: number }>('/tryon/jobs', { method: 'DELETE' });
}

const POLL_MS = 2000;

/**
 * Polls a job until it finishes, calling onUpdate with every change.
 * Resolves with the finished job; rejects if `signal` aborts.
 */
export async function followTryOnJob(
  job: TryOnJob,
  onUpdate: (job: TryOnJob) => void,
  signal: AbortSignal,
): Promise<TryOnJob> {
  let current = job;
  let failures = 0;
  while (current.status === 'queued' || current.status === 'running') {
    if (signal.aborted) throw new Error('aborted');
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, POLL_MS);
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          reject(new Error('aborted'));
        },
        { once: true },
      );
    });
    try {
      current = await fetchTryOnJob(current.id);
      failures = 0;
      onUpdate(current);
    } catch (error) {
      failures += 1;
      // A few dropped polls on mobile data are normal; give up after ~30 s.
      if (failures >= 15) throw error;
    }
  }
  return current;
}
