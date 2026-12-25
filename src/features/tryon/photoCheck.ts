import { TryOnPhotoCheckError } from './services/tryOnApi';
import type { TryOnCropBox, TryOnPhoto } from './types';

export const TARGET_CROP_ASPECT = 3 / 4;
export const UNCHECKED_PHOTO_INFO = "We couldn't check this photo.";

export type PhotoCheckState =
  | { kind: 'idle' }
  | { kind: 'blocking'; uri: string; code: string; message: string }
  | { kind: 'warning'; uri: string; code: string; message: string }
  | { kind: 'info'; message: string };

export type PhotoCheckAction = 'try_again' | 'use_anyway';

export function classifyPhotoUploadError(uri: string, error: unknown): PhotoCheckState | null {
  if (!(error instanceof TryOnPhotoCheckError)) return null;
  if (error.canOverride) {
    return { kind: 'warning', uri, code: error.code, message: error.message };
  }
  return { kind: 'blocking', uri, code: error.code, message: error.message };
}

export function photoCheckActions(state: PhotoCheckState): PhotoCheckAction[] {
  if (state.kind === 'blocking') return ['try_again'];
  if (state.kind === 'warning') return ['try_again', 'use_anyway'];
  return [];
}

export function extractPhotoInfoMessage(photo: TryOnPhoto | null | undefined): string | null {
  const raw = photo?.message ?? photo?.notice ?? photo?.warning ?? null;
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function readCropBox(photo: TryOnPhoto | null | undefined): TryOnCropBox | null {
  const raw = photo?.crop_box ?? photo?.cropBox ?? null;
  if (!Array.isArray(raw) || raw.length !== 4) return null;
  const [rawX, rawY, rawW, rawH] = raw;
  if (
    typeof rawX !== 'number' ||
    typeof rawY !== 'number' ||
    typeof rawW !== 'number' ||
    typeof rawH !== 'number' ||
    !Number.isFinite(rawX) ||
    !Number.isFinite(rawY) ||
    !Number.isFinite(rawW) ||
    !Number.isFinite(rawH) ||
    rawW <= 0 ||
    rawH <= 0
  ) {
    return null;
  }
  const x = clamp01(rawX);
  const y = clamp01(rawY);
  const w = Math.min(1 - x, clamp01(rawW));
  const h = Math.min(1 - y, clamp01(rawH));
  if (w <= 0 || h <= 0) return null;
  return [x, y, w, h];
}

/**
 * Fallback 3:4 center crop rule matching the backend when crop_box is absent.
 * Returns normalized [x, y, w, h] within 0..1.
 */
export function fallbackCropBox(imageWidth: number, imageHeight: number): TryOnCropBox {
  if (!Number.isFinite(imageWidth) || !Number.isFinite(imageHeight) || imageWidth <= 0 || imageHeight <= 0) {
    return [0, 0, 1, 1];
  }
  const ratio = imageWidth / imageHeight;
  if (Math.abs(ratio - TARGET_CROP_ASPECT) < 0.001) {
    return [0, 0, 1, 1];
  }
  if (ratio > TARGET_CROP_ASPECT) {
    // Wider than 3:4: keep full height, center horizontally.
    const w = TARGET_CROP_ASPECT / ratio;
    const x = (1 - w) / 2;
    return [x, 0, w, 1];
  }
  // Taller than 3:4: keep full width, center vertically.
  const h = ratio / TARGET_CROP_ASPECT;
  const y = (1 - h) / 2;
  return [0, y, 1, h];
}

export function resolveCropBox(
  photo: TryOnPhoto | null | undefined,
  imageWidth: number,
  imageHeight: number,
): TryOnCropBox {
  return readCropBox(photo) ?? fallbackCropBox(imageWidth, imageHeight);
}

export type Rect = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type CropOverlayRects = {
  frame: Rect;
  dimTop: Rect;
  dimBottom: Rect;
  dimLeft: Rect;
  dimRight: Rect;
};

export function computeCropOverlayRects(
  cropBox: TryOnCropBox,
  containerWidth: number,
  containerHeight: number,
): CropOverlayRects {
  const [x, y, w, h] = cropBox;
  const left = clamp01(x) * containerWidth;
  const top = clamp01(y) * containerHeight;
  const width = Math.max(0, Math.min(containerWidth - left, clamp01(w) * containerWidth));
  const height = Math.max(0, Math.min(containerHeight - top, clamp01(h) * containerHeight));
  const rightEdge = left + width;
  const bottomEdge = top + height;

  return {
    frame: { left, top, width, height },
    dimTop: { left: 0, top: 0, width: containerWidth, height: top },
    dimBottom: { left: 0, top: bottomEdge, width: containerWidth, height: Math.max(0, containerHeight - bottomEdge) },
    dimLeft: { left: 0, top, width: left, height },
    dimRight: { left: rightEdge, top, width: Math.max(0, containerWidth - rightEdge), height },
  };
}
