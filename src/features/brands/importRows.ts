import { addDays, isDayKey, localDateKey } from '@/features/calendar/dates';
import { validateSaleInput } from '@/features/catalog/sale';
import { hasFit, readFit, type GarmentFit } from '@/features/closet/fit';

import {
  isShoesCategory,
  parseGender,
  parseSizesColumn,
  parseStylesColumn,
  type ProductGender,
} from './productAttributes';

export type ParsedRow = {
  rowNumber: number;
  name: string;
  description: string | null;
  price: number | null;
  category: string | null;
  gender: ProductGender | null;
  styleTags: string[];
  sizes: string[];
  fit: GarmentFit | null;
  imageUrl: string | null;
  salePrice: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  outOfStock: boolean;
  error: string | null;
};

/** Examples for the file brands download. The sale runs from today, so the file imports as it is. */
export const templateRows = () => [
  {
    name: 'Linen Summer Dress',
    description: 'Breathable beige linen midi dress',
    price: 89.99,
    category: 'Dresses',
    gender: 'women',
    styles: 'Minimal, Smart casual',
    sizes: 'XS, S, M, L',
    fit: 'regular',
    image_url: 'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?w=800',
    sale_price: 69.99,
    sale_starts_at: localDateKey(),
    sale_ends_at: addDays(localDateKey(), 14),
    out_of_stock: false,
  },
  {
    name: 'Classic Leather Loafers',
    description: 'Hand-stitched tan leather loafers',
    price: 120,
    category: 'Shoes',
    gender: 'unisex',
    styles: 'Classic, Smart casual',
    sizes: 'EU 39, EU 40, EU 40.5, EU 41',
    fit: '',
    image_url: 'https://images.unsplash.com/photo-1549298916-b41d501d3772?w=800',
    sale_price: '',
    sale_starts_at: '',
    sale_ends_at: '',
    out_of_stock: false,
  },
];

function normalizeKey(key: string): string {
  return key.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function pickField(record: Record<string, unknown>, aliases: string[]): string {
  for (const alias of aliases) {
    const val = record[alias];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

function parseNumberField(raw: string): { value: number | null; invalid: boolean } {
  if (!raw) return { value: null, invalid: false };
  const cleaned = raw.replace(/[$,\s]/g, '');
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed) || parsed < 0) return { value: null, invalid: true };
  return { value: Math.round(parsed * 100) / 100, invalid: false };
}

function parseBoolField(raw: string): boolean {
  const v = raw.trim().toLowerCase();
  return v === 'true' || v === 'yes' || v === '1' || v === 'out' || v === 'out_of_stock';
}

/** A date cell as YYYY-MM-DD. Excel keeps dates as a day number, such as 46388. */
export function sheetDay(raw: string): string {
  if (!raw || isDayKey(raw)) return raw;
  if (/^\d+(\.\d+)?$/.test(raw)) {
    // Day 1 is 1 January 1900, and Excel counts a 29 February 1900 that never was.
    const day = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(raw)) * 86_400_000);
    return day.getUTCFullYear() >= 2000 && day.getUTCFullYear() < 2100 ? day.toISOString().slice(0, 10) : raw;
  }
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? raw : localDateKey(date);
}

export function parseSheetRow(rawRow: Record<string, unknown>, rowNumber: number): ParsedRow {
  const normalized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawRow)) {
    normalized[normalizeKey(k)] = v;
  }

  const name = pickField(normalized, ['name', 'product_name', 'title', 'product']);
  const description = pickField(normalized, ['description', 'desc', 'details']) || null;
  const category = pickField(normalized, ['category', 'type', 'department']) || null;
  const genderParsed = parseGender(pickField(normalized, ['gender']));
  const stylesParsed = parseStylesColumn(pickField(normalized, ['styles', 'style', 'style_tags']));
  const sizesParsed = parseSizesColumn(pickField(normalized, ['sizes', 'size']), category);
  const fitRaw = pickField(normalized, ['fit']);
  const imageUrl =
    pickField(normalized, ['image_url', 'image', 'photo', 'photo_url', 'img', 'picture']) ||
    null;
  const priceParsed = parseNumberField(pickField(normalized, ['price', 'regular_price', 'amount']));
  const saleParsed = parseNumberField(pickField(normalized, ['sale_price', 'discount_price']));
  // The same rules as the product form. The database refuses anything else.
  const sale = validateSaleInput({
    regularPrice: priceParsed.value,
    salePriceText: saleParsed.value == null ? '' : String(saleParsed.value),
    saleStartsAtText: sheetDay(pickField(normalized, ['sale_starts_at', 'sale_start'])),
    saleEndsAtText: sheetDay(pickField(normalized, ['sale_ends_at', 'sale_end'])),
  });
  const outOfStockRaw = pickField(normalized, ['out_of_stock', 'outofstock', 'sold_out']);
  const inStockRaw = pickField(normalized, ['in_stock', 'instock', 'available']);
  const outOfStock = outOfStockRaw
    ? parseBoolField(outOfStockRaw)
    : inStockRaw
      ? !parseBoolField(inStockRaw)
      : false;

  let error: string | null = null;
  if (!name) {
    error = 'Missing product name';
  } else if (priceParsed.invalid) {
    error = 'Invalid price';
  } else if (saleParsed.invalid) {
    error = 'Invalid sale price';
  } else if (!sale.ok) {
    error = sale.error;
  } else if (imageUrl && !/^https?:\/\//i.test(imageUrl)) {
    error = 'Image URL must start with http:// or https://';
  } else if (genderParsed.invalid) {
    error = 'Invalid gender (use women, men, or unisex)';
  } else if (stylesParsed.invalid.length > 0) {
    error = `Unknown style: ${stylesParsed.invalid.join(', ')}`;
  } else if (sizesParsed.invalid.length > 0) {
    error = isShoesCategory(category)
      ? `Invalid shoe size: ${sizesParsed.invalid.join(', ')} (use EU 35–46)`
      : `Invalid size: ${sizesParsed.invalid.join(', ')} (use XS–XL)`;
  } else if (fitRaw && !readFit(fitRaw)) {
    error = 'Invalid fit (use fitted, regular, or oversized)';
  }

  return {
    rowNumber,
    name,
    description,
    price: priceParsed.value,
    category,
    gender: genderParsed.value,
    styleTags: stylesParsed.tags,
    sizes: sizesParsed.sizes,
    fit: hasFit(category) ? readFit(fitRaw) : null,
    imageUrl,
    salePrice: sale.ok ? sale.salePrice : saleParsed.value,
    saleStartsAt: sale.ok ? sale.saleStartsAt : null,
    saleEndsAt: sale.ok ? sale.saleEndsAt : null,
    outOfStock,
    error,
  };
}
