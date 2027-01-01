const MUSE_CATEGORIES = new Set([
  'tops',
  'bottoms',
  'one-piece',
  'outerwear',
  'footwear',
  'accessories',
]);

const CATEGORY_ALIASES: Record<string, string> = {
  shoes: 'footwear',
  shoe: 'footwear',
  pants: 'bottoms',
  dress: 'one-piece',
  dresses: 'one-piece',
  accessory: 'accessories',
  bag: 'accessories',
  bags: 'accessories',
  jewelry: 'accessories',
};

/** The category Muse knows a closet piece by, or null when it has no use for it. */
export function museCategory(category: string | null | undefined): string | null {
  const raw = (category ?? '').toLowerCase();
  const known = CATEGORY_ALIASES[raw] ?? raw;
  return MUSE_CATEGORIES.has(known) ? known : null;
}
