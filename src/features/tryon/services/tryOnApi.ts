import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { nestDevBaseUrl } from '@/lib/devHost';
import { supabase } from '@/lib/supabase';

import type { TryOnJob, TryOnPhoto, TryOnSelection } from '../types';

type Envelope<T> = {
  success?: boolean;
  data?: T;
  message?: string;
  errors?: string[];
};

async function accessToken() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error('Sign in to use See it on me.');
  }
  return token;
}

function networkError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  if (/Network request failed|Failed to fetch|ECONNREFUSED|timed out/i.test(message)) {
    return new Error(`Can't reach the Closette server at ${nestDevBaseUrl()}. Check that it's running.`);
  }
  return error instanceof Error ? error : new Error(message);
}

function unwrap<T>(status: number, body: Envelope<T> | null): T {
  if (status < 200 || status >= 300 || body?.success === false) {
    throw new Error(body?.message || `The server answered ${status}.`);
  }
  if (body && typeof body === 'object' && 'data' in body) {
    return body.data as T;
  }
  return body as T;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken();
  let response: Response;
  try {
    response = await fetch(`${nestDevBaseUrl()}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body && !(init.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
  } catch (error) {
    throw networkError(error);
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

export async function uploadTryOnPhoto(uri: string): Promise<TryOnPhoto> {
  const lower = uri.split('?')[0]?.toLowerCase() ?? '';
  const mimeType = lower.endsWith('.png') ? 'image/png' : lower.endsWith('.webp') ? 'image/webp' : 'image/jpeg';

  if (Platform.OS === 'web') {
    const form = new FormData();
    const blob = await (await fetch(uri)).blob();
    form.append('file', blob, `photo.${mimeType.split('/')[1]}`);
    return request<TryOnPhoto>('/tryon/photo', { method: 'POST', body: form });
  }

  const token = await accessToken();
  try {
    const result = await FileSystem.uploadAsync(`${nestDevBaseUrl()}/tryon/photo`, uri, {
      httpMethod: 'POST',
      uploadType: FileSystem.FileSystemUploadType.MULTIPART,
      fieldName: 'file',
      mimeType,
      headers: { Authorization: `Bearer ${token}` },
    });
    let body: Envelope<TryOnPhoto> | null = null;
    try {
      body = JSON.parse(result.body) as Envelope<TryOnPhoto>;
    } catch {
      body = null;
    }
    return unwrap(result.status, body);
  } catch (error) {
    throw networkError(error);
  }
}

export function deleteTryOnPhoto() {
  return request<TryOnPhoto>('/tryon/photo', { method: 'DELETE' });
}

export function createTryOnJob(pieces: TryOnSelection[]) {
  return request<TryOnJob>('/tryon/jobs', {
    method: 'POST',
    body: JSON.stringify({
      pieces: pieces.map((piece) => ({ source: piece.source, id: piece.id })),
    }),
  });
}

export function fetchTryOnJob(jobId: string) {
  return request<TryOnJob>(`/tryon/jobs/${jobId}`);
}

export function fetchTryOnGallery() {
  return request<TryOnJob[]>('/tryon/jobs');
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
