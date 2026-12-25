import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library/legacy';
import * as Sharing from 'expo-sharing';
import { Share } from 'react-native';

import type { TryOnJob } from './types';

// Note: on Android, Expo Go can't fully access the photo library, so test
// "Save to photos" on iOS or a development build.

export const PHOTO_ACCESS_DENIED_MESSAGE = 'Allow photo access in Settings to save looks.';
export const SAVED_TO_PHOTOS_MESSAGE = 'Saved to your photos.';

function extensionForUrl(url: string): string {
  const clean = url.split('?')[0]?.toLowerCase() ?? '';
  if (clean.endsWith('.png')) return 'png';
  if (clean.endsWith('.webp')) return 'webp';
  return 'jpg';
}

function mimeTypeForExtension(ext: string): string {
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return 'image/jpeg';
}

export async function downloadLookToCache(resultUrl: string, jobId: string): Promise<{ uri: string; mimeType: string }> {
  if (!FileSystem.cacheDirectory) {
    throw new Error('Local cache is not available on this device.');
  }
  const ext = extensionForUrl(resultUrl);
  const safeId = jobId.replace(/[^a-zA-Z0-9_-]/g, '_') || 'look';
  const targetUri = `${FileSystem.cacheDirectory}closette-look-${safeId}.${ext}`;
  const result = await FileSystem.downloadAsync(resultUrl, targetUri);
  if (result.status < 200 || result.status >= 300 || !result.uri) {
    throw new Error('Could not download this look.');
  }
  return { uri: result.uri, mimeType: mimeTypeForExtension(ext) };
}

export async function shareLookPicture(
  job: Pick<TryOnJob, 'id' | 'resultUrl' | 'pieces'>,
): Promise<'file' | 'fallback'> {
  if (!job.resultUrl) {
    throw new Error('This look is no longer available to share.');
  }
  const available = await Sharing.isAvailableAsync();
  if (available) {
    const file = await downloadLookToCache(job.resultUrl, job.id);
    await Sharing.shareAsync(file.uri, {
      mimeType: file.mimeType,
      dialogTitle: 'Share your Closette look',
    });
    return 'file';
  }

  await Share.share({
    message: `My Closette look: ${job.pieces.map((piece) => piece.name).join(', ')}\n${job.resultUrl}`,
    url: job.resultUrl,
  });
  return 'fallback';
}

export type SaveLookResult =
  | { status: 'saved'; message: string }
  | { status: 'denied'; message: string };

export async function saveLookToPhotos(
  job: Pick<TryOnJob, 'id' | 'resultUrl'>,
): Promise<SaveLookResult> {
  if (!job.resultUrl) {
    throw new Error('This look is no longer available to save.');
  }
  // Request write-only permission so we only ask to add photos.
  const permission = await MediaLibrary.requestPermissionsAsync(true);
  if (!permission.granted) {
    return { status: 'denied', message: PHOTO_ACCESS_DENIED_MESSAGE };
  }
  const file = await downloadLookToCache(job.resultUrl, job.id);
  await MediaLibrary.saveToLibraryAsync(file.uri);
  return { status: 'saved', message: SAVED_TO_PHOTOS_MESSAGE };
}

export function formatDeletedLooksMessage(deleted: number): string {
  return deleted === 1 ? 'Deleted 1 look.' : `Deleted ${deleted} looks.`;
}
