import { museCategory } from '@/features/muse/services/museCategory';

/** How a piece sits on the body. Muse uses it to balance an outfit's proportions. */
export const FITS = ['fitted', 'regular', 'oversized'] as const;
export type GarmentFit = (typeof FITS)[number];

/** What a piece counts as until someone says otherwise. */
export const DEFAULT_FIT: GarmentFit = 'regular';

const SIZED = new Set(['tops', 'bottoms', 'one-piece', 'outerwear']);

/** Shoes, bags and jewelry have no fit. Takes a closet or a shop category. */
export function hasFit(category: string | null | undefined): boolean {
  return SIZED.has(museCategory(category) ?? '');
}

export function readFit(value: unknown): GarmentFit | null {
  const fit = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return FITS.find((known) => known === fit) ?? null;
}

export function fitLabel(fit: GarmentFit): string {
  return fit.charAt(0).toUpperCase() + fit.slice(1);
}
