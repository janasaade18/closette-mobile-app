/// <reference types="jest" />

const mockUploadAsync = jest.fn();
const mockDownloadAsync = jest.fn();

jest.mock('expo-file-system/legacy', () => ({
  cacheDirectory: 'file:///cache/',
  FileSystemUploadType: { MULTIPART: 1 },
  uploadAsync: (...args: unknown[]) => mockUploadAsync(...args),
  downloadAsync: (...args: unknown[]) => mockDownloadAsync(...args),
}));

const mockIsAvailableAsync = jest.fn();
const mockShareAsync = jest.fn();

jest.mock('expo-sharing', () => ({
  isAvailableAsync: (...args: unknown[]) => mockIsAvailableAsync(...args),
  shareAsync: (...args: unknown[]) => mockShareAsync(...args),
}));

const mockRequestPermissionsAsync = jest.fn();
const mockSaveToLibraryAsync = jest.fn();

jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: (...args: unknown[]) => mockRequestPermissionsAsync(...args),
  saveToLibraryAsync: (...args: unknown[]) => mockSaveToLibraryAsync(...args),
}));

jest.mock('@/lib/authHeader', () => ({
  authHeader: jest.fn(async () => ({ Authorization: 'Bearer test-token' })),
}));

jest.mock('@/lib/devHost', () => ({
  nestDevBaseUrl: () => 'http://localhost:3000',
}));

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

import { Share } from 'react-native';

import {
  formatDeletedLooksMessage,
  PHOTO_ACCESS_DENIED_MESSAGE,
  SAVED_TO_PHOTOS_MESSAGE,
  saveLookToPhotos,
  shareLookPicture,
} from '../lookMedia';
import {
  classifyPhotoUploadError,
  computeCropOverlayRects,
  extractPhotoInfoMessage,
  fallbackCropBox,
  photoCheckActions,
  resolveCropBox,
  UNCHECKED_PHOTO_INFO,
} from '../photoCheck';
import {
  deleteAllTryOnJobs,
  deleteTryOnJob,
  TryOnPhotoCheckError,
  uploadTryOnPhoto,
} from '../services/tryOnApi';
import type { TryOnJob, TryOnPhoto } from '../types';

const mockFetch = jest.fn();

beforeEach(() => {
  mockUploadAsync.mockReset();
  mockDownloadAsync.mockReset();
  mockIsAvailableAsync.mockReset();
  mockShareAsync.mockReset();
  mockRequestPermissionsAsync.mockReset();
  mockSaveToLibraryAsync.mockReset();
  mockFetch.mockReset();
  (globalThis as unknown as { fetch: unknown }).fetch = mockFetch;
});

describe('photo check: blocking vs warning buttons & useAnyway re-upload', () => {
  it('shows only "Try again" for blocking photo errors (no person / more than one)', async () => {
    mockUploadAsync.mockResolvedValue({
      status: 422,
      body: JSON.stringify({
        code: 'no_person',
        message: 'We could not find a person in this photo.',
        canOverride: false,
      }),
    });

    let caught: unknown = null;
    try {
      await uploadTryOnPhoto('file:///tmp/empty.jpg');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(TryOnPhotoCheckError);
    const state = classifyPhotoUploadError('file:///tmp/empty.jpg', caught);
    expect(state).toEqual({
      kind: 'blocking',
      uri: 'file:///tmp/empty.jpg',
      code: 'no_person',
      message: 'We could not find a person in this photo.',
    });
    expect(photoCheckActions(state!)).toEqual(['try_again']);
  });

  it('shows "Try again" and "Use it anyway" for warning errors and re-uploads with useAnyway=true', async () => {
    mockUploadAsync.mockResolvedValueOnce({
      status: 422,
      body: JSON.stringify({
        code: 'dim_lighting',
        message: 'Try brighter light for a cleaner look.',
        canOverride: true,
      }),
    });

    let caught: unknown = null;
    try {
      await uploadTryOnPhoto('file:///tmp/dim.jpg');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(TryOnPhotoCheckError);
    const state = classifyPhotoUploadError('file:///tmp/dim.jpg', caught);
    expect(state?.kind).toBe('warning');
    expect(photoCheckActions(state!)).toEqual(['try_again', 'use_anyway']);

    mockUploadAsync.mockResolvedValueOnce({
      status: 200,
      body: JSON.stringify({
        hasPhoto: true,
        photoUrl: 'https://cdn.example.com/user-photo.jpg',
        crop_box: [0.1, 0, 0.8, 1],
      }),
    });

    const saved = await uploadTryOnPhoto('file:///tmp/dim.jpg', { useAnyway: true });
    expect(mockUploadAsync).toHaveBeenLastCalledWith(
      'http://localhost:3000/tryon/photo',
      'file:///tmp/dim.jpg',
      expect.objectContaining({
        httpMethod: 'POST',
        fieldName: 'file',
        parameters: { useAnyway: 'true' },
      }),
    );
    expect(saved.hasPhoto).toBe(true);
    expect(saved.crop_box).toEqual([0.1, 0, 0.8, 1]);
  });

  it('keeps the saved photo and extracts the info line when check could not run', async () => {
    mockUploadAsync.mockResolvedValue({
      status: 200,
      body: JSON.stringify({
        success: true,
        data: {
          hasPhoto: true,
          photoUrl: 'https://cdn.example.com/user-photo.jpg',
          crop_box: [0, 0.05, 1, 0.9],
        },
        message: UNCHECKED_PHOTO_INFO,
      }),
    });

    const saved = await uploadTryOnPhoto('file:///tmp/ok.jpg');
    expect(saved.hasPhoto).toBe(true);
    expect(extractPhotoInfoMessage(saved)).toBe("We couldn't check this photo.");
  });
});

describe('crop overlay from crop_box', () => {
  it('computes dimmed regions outside backend crop_box', () => {
    const photo: TryOnPhoto = {
      hasPhoto: true,
      photoUrl: 'https://cdn.example.com/p.jpg',
      crop_box: [0.1, 0.05, 0.8, 0.9],
    };
    const box = resolveCropBox(photo, 1000, 1000);
    expect(box).toEqual([0.1, 0.05, 0.8, 0.9]);

    const rects = computeCropOverlayRects(box, 200, 300);
    expect(rects.frame).toEqual({ left: 20, top: 15, width: 160, height: 270 });
    expect(rects.dimTop).toEqual({ left: 0, top: 0, width: 200, height: 15 });
    expect(rects.dimBottom).toEqual({ left: 0, top: 285, width: 200, height: 15 });
    expect(rects.dimLeft).toEqual({ left: 0, top: 15, width: 20, height: 270 });
    expect(rects.dimRight).toEqual({ left: 180, top: 15, width: 20, height: 270 });
  });

  it('falls back to centered 3:4 crop when crop_box is missing', () => {
    // Wide 1:1 image -> width = 0.75 centered
    const wide = fallbackCropBox(1000, 1000);
    expect(wide[0]).toBeCloseTo(0.125, 5);
    expect(wide[1]).toBe(0);
    expect(wide[2]).toBeCloseTo(0.75, 5);
    expect(wide[3]).toBe(1);

    // Tall 9:16 image -> height = (9/16)/(3/4) = 0.75 centered
    const tall = fallbackCropBox(900, 1600);
    expect(tall[0]).toBe(0);
    expect(tall[1]).toBeCloseTo(0.125, 5);
    expect(tall[2]).toBe(1);
    expect(tall[3]).toBeCloseTo(0.75, 5);
  });
});

describe('share look picture & save to photos', () => {
  const sampleJob: Pick<TryOnJob, 'id' | 'resultUrl' | 'pieces'> = {
    id: 'job-42',
    resultUrl: 'https://cdn.example.com/results/job-42.webp?token=abc',
    pieces: [
      {
        source: 'closet',
        id: 'g-1',
        slot: 'top',
        name: 'White Linen Shirt',
        imageUrl: null,
        brandId: null,
        brandName: null,
        price: null,
      },
    ],
  };

  it('downloads the full-size look to a local cache file and shares via expo-sharing', async () => {
    mockIsAvailableAsync.mockResolvedValue(true);
    mockDownloadAsync.mockResolvedValue({
      status: 200,
      uri: 'file:///cache/closette-look-job-42.webp',
    });
    mockShareAsync.mockResolvedValue(undefined);

    const mode = await shareLookPicture(sampleJob);
    expect(mode).toBe('file');
    expect(mockDownloadAsync).toHaveBeenCalledWith(
      sampleJob.resultUrl,
      'file:///cache/closette-look-job-42.webp',
    );
    expect(mockShareAsync).toHaveBeenCalledWith(
      'file:///cache/closette-look-job-42.webp',
      expect.objectContaining({ mimeType: 'image/webp' }),
    );
  });

  it('falls back to Share.share when expo-sharing is unavailable', async () => {
    mockIsAvailableAsync.mockResolvedValue(false);
    const shareSpy = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });

    const mode = await shareLookPicture(sampleJob);
    expect(mode).toBe('fallback');
    expect(mockDownloadAsync).not.toHaveBeenCalled();
    expect(shareSpy).toHaveBeenCalledWith(
      expect.objectContaining({ url: sampleJob.resultUrl }),
    );

    shareSpy.mockRestore();
  });

  it('returns settings message when photo permission is refused', async () => {
    mockRequestPermissionsAsync.mockResolvedValue({ granted: false });

    const result = await saveLookToPhotos(sampleJob);
    expect(result).toEqual({
      status: 'denied',
      message: PHOTO_ACCESS_DENIED_MESSAGE,
    });
    expect(mockDownloadAsync).not.toHaveBeenCalled();
    expect(mockSaveToLibraryAsync).not.toHaveBeenCalled();
  });

  it('saves downloaded look to library when permission is granted', async () => {
    mockRequestPermissionsAsync.mockResolvedValue({ granted: true });
    mockDownloadAsync.mockResolvedValue({
      status: 200,
      uri: 'file:///cache/closette-look-job-42.webp',
    });
    mockSaveToLibraryAsync.mockResolvedValue(undefined);

    const result = await saveLookToPhotos(sampleJob);
    expect(result).toEqual({
      status: 'saved',
      message: SAVED_TO_PHOTOS_MESSAGE,
    });
    expect(mockRequestPermissionsAsync).toHaveBeenCalledWith(true);
    expect(mockSaveToLibraryAsync).toHaveBeenCalledWith('file:///cache/closette-look-job-42.webp');
  });
});

describe('delete look & delete all looks', () => {
  it('deletes one look via DELETE /tryon/jobs/:jobId (204) and removes it from the list', async () => {
    mockFetch.mockResolvedValue({
      status: 204,
      json: async () => {
        throw new Error('empty');
      },
    });

    const gallery: Array<Pick<TryOnJob, 'id'>> = [{ id: 'job-1' }, { id: 'job-2' }, { id: 'job-3' }];
    await deleteTryOnJob('job-2');
    const remaining = gallery.filter((item) => item.id !== 'job-2');

    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:3000/tryon/jobs/job-2',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(remaining.map((item) => item.id)).toEqual(['job-1', 'job-3']);
  });

  it('deletes all looks via DELETE /tryon/jobs and formats the deleted count', async () => {
    mockFetch.mockResolvedValue({
      status: 200,
      json: async () => ({ deleted: 5 }),
    });

    const result = await deleteAllTryOnJobs();
    expect(mockFetch).toHaveBeenCalledWith(
      'http://localhost:3000/tryon/jobs',
      expect.objectContaining({ method: 'DELETE' }),
    );
    expect(result).toEqual({ deleted: 5 });
    expect(formatDeletedLooksMessage(result.deleted)).toBe('Deleted 5 looks.');
    expect(formatDeletedLooksMessage(1)).toBe('Deleted 1 look.');
  });
});
