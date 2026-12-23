export const PRODUCT_GENDERS = ['women', 'men', 'unisex'] as const;
export type ProductGender = (typeof PRODUCT_GENDERS)[number];

export const PRODUCT_STYLE_OPTIONS = [
  { label: 'Minimal', tag: 'minimal' },
  { label: 'Streetwear', tag: 'streetwear' },
  { label: 'Smart casual', tag: 'polished' },
  { label: 'Sporty', tag: 'sporty' },
  { label: 'Classic', tag: 'classic' },
  { label: 'Boho', tag: 'boho' },
  { label: 'Y2K', tag: 'y2k' },
  { label: 'Modest', tag: 'modest' },
  { label: 'Elegant', tag: 'elegant' },
  { label: 'Vintage', tag: 'vintage' },
] as const;

export const CLOTHING_SIZES = ['XS', 'S', 'M', 'L', 'XL'] as const;

export const SHOE_SIZES: readonly string[] = Array.from({ length: 23 }, (_, idx) => {
  const num = 35 + idx * 0.5;
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
});

export function formatSizeLabel(
  size: string,
  category: string | null | undefined,
): string {
  if (isShoesCategory(category)) {
    const cleaned = size.trim().replace(/^eu\s*/i, '');
    return `EU ${cleaned}`;
  }
  return size;
}

export function isShoesCategory(category: string | null | undefined): boolean {
  return (category ?? '').trim().toLowerCase() === 'shoes';
}

export function sizeOptionsForCategory(category: string | null | undefined): readonly string[] {
  return isShoesCategory(category) ? SHOE_SIZES : CLOTHING_SIZES;
}

const GENDER_SET = new Set<string>(PRODUCT_GENDERS);

export function parseGender(raw: string | null | undefined): {
  value: ProductGender | null;
  invalid: boolean;
} {
  const trimmed = (raw ?? '').trim().toLowerCase();
  if (!trimmed) return { value: null, invalid: false };
  if (GENDER_SET.has(trimmed)) {
    return { value: trimmed as ProductGender, invalid: false };
  }
  return { value: null, invalid: true };
}

const STYLE_LOOKUP = new Map<string, string>();
for (const opt of PRODUCT_STYLE_OPTIONS) {
  STYLE_LOOKUP.set(opt.label.toLowerCase(), opt.tag);
  STYLE_LOOKUP.set(opt.tag.toLowerCase(), opt.tag);
  // Also accept hyphenated/underscored smart-casual
  if (opt.label === 'Smart casual') {
    STYLE_LOOKUP.set('smart-casual', opt.tag);
    STYLE_LOOKUP.set('smart_casual', opt.tag);
  }
}

export function styleLabelToTag(raw: string): string | null {
  const key = raw.trim().toLowerCase();
  if (!key) return null;
  return STYLE_LOOKUP.get(key) ?? null;
}

export function normalizeStyleTags(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const val of values) {
    const tag = styleLabelToTag(val);
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      result.push(tag);
    }
  }
  return result;
}

export function parseStylesColumn(raw: string): {
  tags: string[];
  invalid: string[];
} {
  const trimmed = raw.trim();
  if (!trimmed) return { tags: [], invalid: [] };
  const tags: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const tag = styleLabelToTag(token);
    if (!tag) {
      invalid.push(token);
    } else if (!seen.has(tag)) {
      seen.add(tag);
      tags.push(tag);
    }
  }
  return { tags, invalid };
}

const CLOTHING_SIZE_SET = new Set<string>(CLOTHING_SIZES);

export function validateSize(
  raw: string,
  category: string | null | undefined,
): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (isShoesCategory(category)) {
    const cleaned = trimmed.replace(/^eu\s*/i, '');
    if (!/^\d+(\.5|\.0)?$/.test(cleaned)) return null;
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 35 || num > 46) return null;
    // Only whole or .5 sizes allowed
    if (Math.round(num * 2) !== num * 2) return null;
    return Number.isInteger(num) ? String(num) : num.toFixed(1);
  }

  const upper = trimmed.toUpperCase();
  return CLOTHING_SIZE_SET.has(upper) ? upper : null;
}

export function parseSizesColumn(
  raw: string,
  category: string | null | undefined,
): {
  sizes: string[];
  invalid: string[];
} {
  const trimmed = raw.trim();
  if (!trimmed) return { sizes: [], invalid: [] };
  const sizes: string[] = [];
  const invalid: string[] = [];
  const seen = new Set<string>();
  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const valid = validateSize(token, category);
    if (!valid) {
      invalid.push(token);
    } else if (!seen.has(valid)) {
      seen.add(valid);
      sizes.push(valid);
    }
  }
  return { sizes, invalid };
}

export type DetectedFieldName = 'subcategory' | 'primary_color' | 'pattern';

export type DetectedFieldValues = {
  subcategory: string | null;
  primaryColor: string | null;
  pattern: string | null;
};

function normField(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

/**
 * Adds any changed detected field name to `corrected_fields` and never removes
 * fields that were already recorded as corrected.
 */
export function mergeCorrectedFields(
  existing: readonly string[] | null | undefined,
  initial: DetectedFieldValues,
  next: DetectedFieldValues,
): string[] {
  const set = new Set<string>((existing ?? []).filter(Boolean));
  if (normField(next.subcategory) !== normField(initial.subcategory)) {
    set.add('subcategory');
  }
  if (normField(next.primaryColor) !== normField(initial.primaryColor)) {
    set.add('primary_color');
  }
  if (normField(next.pattern) !== normField(initial.pattern)) {
    set.add('pattern');
  }
  return Array.from(set);
}
