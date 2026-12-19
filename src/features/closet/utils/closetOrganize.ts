import {
  garmentCategoryLabel,
  garmentColorName,
  garmentDisplayName,
} from '@/features/closet/services/closetApi';
import type { ClosetGarment } from '@/features/closet/types';

export type ClosetBucket =
  | 'all'
  | 'tops'
  | 'bottoms'
  | 'one-piece'
  | 'outerwear'
  | 'footwear'
  | 'accessories';

export type ClosetSortKey = 'newest' | 'oldest' | 'name' | 'color' | 'confidence';

/** Shown instead of "Unknown" when the classifier abstains on pattern or texture. */
export const UNKNOWN_PATTERN_COPY = 'Closette has never felt such pattern';
export const UNKNOWN_TEXTURE_COPY = 'Closette has never felt such texture';

export const CLOSET_BUCKETS: { id: ClosetBucket; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'tops', label: 'Tops' },
  { id: 'bottoms', label: 'Bottoms' },
  { id: 'one-piece', label: 'One-piece' },
  { id: 'outerwear', label: 'Outerwear' },
  { id: 'footwear', label: 'Footwear' },
  { id: 'accessories', label: 'Accessories' },
];

export const CLOSET_SORT_OPTIONS: { id: ClosetSortKey; label: string }[] = [
  { id: 'newest', label: 'Newest first' },
  { id: 'oldest', label: 'Oldest first' },
  { id: 'name', label: 'Name A–Z' },
  { id: 'color', label: 'Colour' },
  { id: 'confidence', label: 'AI confidence' },
];

export function resolveClosetBucket(garment: ClosetGarment): Exclude<ClosetBucket, 'all'> {
  const raw = `${garment.category ?? ''} ${garment.subcategory ?? ''}`.toLowerCase();
  if (
    raw.includes('one-piece') ||
    raw.includes('dress') ||
    raw.includes('jumpsuit') ||
    raw.includes('romper')
  ) {
    return 'one-piece';
  }
  if (
    raw.includes('outer') ||
    raw.includes('coat') ||
    raw.includes('jacket') ||
    raw.includes('blazer') ||
    raw.includes('trench') ||
    raw.includes('rain')
  ) {
    return 'outerwear';
  }
  if (
    raw.includes('shoe') ||
    raw.includes('footwear') ||
    raw.includes('sneaker') ||
    raw.includes('boot') ||
    raw.includes('sandal') ||
    raw.includes('heel') ||
    raw.includes('flat')
  ) {
    return 'footwear';
  }
  if (
    raw.includes('accessor') ||
    raw.includes('hat') ||
    raw.includes('scarf') ||
    raw.includes('belt') ||
    raw.includes('bag') ||
    raw.includes('glove')
  ) {
    return 'accessories';
  }
  if (
    raw.includes('bottom') ||
    raw.includes('pant') ||
    raw.includes('jean') ||
    raw.includes('trouser') ||
    raw.includes('chino') ||
    raw.includes('short') ||
    raw.includes('skirt') ||
    raw.includes('legging')
  ) {
    return 'bottoms';
  }
  if (
    raw.includes('top') ||
    raw.includes('shirt') ||
    raw.includes('tee') ||
    raw.includes('polo') ||
    raw.includes('blouse') ||
    raw.includes('sweater') ||
    raw.includes('hoodie') ||
    raw.includes('tank') ||
    raw.includes('sweat')
  ) {
    return 'tops';
  }
  // Fall back to stored category id when it already matches taxonomy.
  const category = (garment.category ?? '').toLowerCase();
  if (
    category === 'tops' ||
    category === 'bottoms' ||
    category === 'one-piece' ||
    category === 'outerwear' ||
    category === 'footwear' ||
    category === 'accessories'
  ) {
    return category;
  }
  return 'accessories';
}

export function bucketLabel(bucket: ClosetBucket) {
  return CLOSET_BUCKETS.find((item) => item.id === bucket)?.label ?? 'All';
}

export function garmentPatternLabel(garment: ClosetGarment) {
  const raw = garment.pattern?.primary?.trim();
  if (!raw || raw.toLowerCase() === 'unknown') return null;
  return raw
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function garmentTextureLabel(garment: ClosetGarment) {
  const raw = garment.texture?.primary?.trim();
  if (!raw || raw.toLowerCase() === 'unknown') return null;
  return raw
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function garmentSearchBlob(garment: ClosetGarment) {
  return [
    garmentDisplayName(garment),
    garmentCategoryLabel(garment),
    garment.category,
    garment.subcategory,
    garmentColorName(garment),
    garmentPatternLabel(garment),
    garmentTextureLabel(garment),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function countByBucket(garments: ClosetGarment[]) {
  const counts: Record<ClosetBucket, number> = {
    all: garments.length,
    tops: 0,
    bottoms: 0,
    'one-piece': 0,
    outerwear: 0,
    footwear: 0,
    accessories: 0,
  };
  for (const garment of garments) {
    counts[resolveClosetBucket(garment)] += 1;
  }
  return counts;
}

export function uniqueColorPalette(garments: ClosetGarment[]) {
  const seen = new Map<string, string>();
  for (const garment of garments) {
    const name = garmentColorName(garment);
    const hex = garment.color?.primary?.hex ?? '#1B3A5F';
    if (!seen.has(name)) seen.set(name, hex);
  }
  return Array.from(seen.entries()).map(([name, color]) => ({ name, color }));
}

export function uniquePatterns(garments: ClosetGarment[]) {
  const set = new Set<string>();
  for (const garment of garments) {
    const label = garmentPatternLabel(garment);
    if (label) set.add(label);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

export function filterAndSortGarments(input: {
  garments: ClosetGarment[];
  bucket: ClosetBucket;
  color: string | null;
  pattern: string | null;
  query: string;
  sort: ClosetSortKey;
}) {
  const query = input.query.trim().toLowerCase();
  const filtered = input.garments.filter((garment) => {
    if (input.bucket !== 'all' && resolveClosetBucket(garment) !== input.bucket) {
      return false;
    }
    if (input.color && garmentColorName(garment) !== input.color) {
      return false;
    }
    if (input.pattern && garmentPatternLabel(garment) !== input.pattern) {
      return false;
    }
    if (query && !garmentSearchBlob(garment).includes(query)) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (input.sort) {
      case 'oldest':
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      case 'name':
        return garmentDisplayName(a).localeCompare(garmentDisplayName(b));
      case 'color':
        return garmentColorName(a).localeCompare(garmentColorName(b));
      case 'confidence':
        return (b.confidence ?? 0) - (a.confidence ?? 0);
      case 'newest':
      default:
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    }
  });
  return sorted;
}
