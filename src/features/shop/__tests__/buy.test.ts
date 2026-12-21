/// <reference types="jest" />

import { Alert, Linking } from 'react-native';

import { mapProduct } from '@/features/catalog/api';
import { isSafeBuyUrl, openBuyLink } from '@/features/shop/buy';
import type { BrandProductRow } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn() },
    from: jest.fn(),
    storage: {
      from: jest.fn(() => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn.example/${path}` } }),
      })),
    },
  },
}));

const getSession = supabase.auth.getSession as jest.Mock;
const fromMock = supabase.from as jest.Mock;

function productRow(overrides: Partial<BrandProductRow> = {}): BrandProductRow {
  return {
    id: 'prod-1',
    brand_id: 'brand-1',
    name: 'Linen shirt',
    description: null,
    price: 40,
    category: 'Tops',
    image_path: null,
    image_url: 'https://cdn.example/shirt.jpg',
    subcategory: null,
    primary_color: null,
    secondary_colors: null,
    formality: null,
    gender: null,
    style_tags: null,
    pattern: null,
    temperature_min_c: null,
    temperature_max_c: null,
    jewelry_kind: null,
    necklace_length_mm: null,
    necklace_width_mm: null,
    pendant_diameter_mm: null,
    measure_image_path: null,
    try_on_asset_url: null,
    try_on_enabled: false,
    measure_confidence: null,
    measure_status: null,
    measure_model_version: null,
    is_active: true,
    is_featured: false,
    featured_at: null,
    affiliate_url: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

async function flushLog() {
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
}

describe('buy links', () => {
  const openURL = jest.spyOn(Linking, 'openURL');
  const alert = jest.spyOn(Alert, 'alert');

  beforeEach(() => {
    getSession.mockReset();
    fromMock.mockReset();
    openURL.mockReset();
    alert.mockReset();
    getSession.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } }, error: null });
    openURL.mockResolvedValue(undefined);
    fromMock.mockReturnValue({
      insert: jest.fn(async () => ({ error: null })),
    });
  });

  test('isSafeBuyUrl accepts https and rejects unsafe values', () => {
    expect(isSafeBuyUrl('https://brand.example/product')).toBe(true);
    expect(isSafeBuyUrl(null)).toBe(false);
    expect(isSafeBuyUrl('')).toBe(false);
    expect(isSafeBuyUrl('http://x.com')).toBe(false);
    expect(isSafeBuyUrl('x.com')).toBe(false);
    expect(isSafeBuyUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeBuyUrl('https://a b.com')).toBe(false);
    expect(isSafeBuyUrl(`https://${'a'.repeat(2041)}`)).toBe(false);
  });

  test('openBuyLink logs the click and opens a safe link', async () => {
    const insert = jest.fn(async () => ({ error: null }));
    fromMock.mockReturnValue({ insert });

    await expect(
      openBuyLink({ id: 'prod-1', affiliateUrl: 'https://brand.example/shirt' }, 'shop'),
    ).resolves.toBe(true);
    await flushLog();

    expect(insert).toHaveBeenCalledWith({
      product_id: 'prod-1',
      event_type: 'buy_click',
      source: 'shop',
    });
    expect(openURL).toHaveBeenCalledWith('https://brand.example/shirt');
  });

  test('openBuyLink does nothing without a safe link', async () => {
    await expect(openBuyLink({ id: 'prod-1', affiliateUrl: null }, 'shop')).resolves.toBe(false);
    await flushLog();
    expect(fromMock).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
  });

  test('openBuyLink still opens the link when logging fails', async () => {
    fromMock.mockReturnValue({
      insert: jest.fn(async () => ({ error: { message: 'insert failed' } })),
    });

    await expect(
      openBuyLink({ id: 'prod-1', affiliateUrl: 'https://brand.example/shirt' }, 'home'),
    ).resolves.toBe(true);
    expect(openURL).toHaveBeenCalledWith('https://brand.example/shirt');
  });

  test('openBuyLink opens the link without logging when signed out', async () => {
    getSession.mockResolvedValue({ data: { session: null }, error: null });

    await expect(
      openBuyLink({ id: 'prod-1', affiliateUrl: 'https://brand.example/shirt' }, 'featured'),
    ).resolves.toBe(true);
    await flushLog();

    expect(openURL).toHaveBeenCalledWith('https://brand.example/shirt');
    expect(fromMock).not.toHaveBeenCalled();
  });

  test('mapProduct maps affiliate_url to affiliateUrl', () => {
    const mapped = mapProduct(
      productRow({ affiliate_url: 'https://brand.example/shirt' }),
      'Atelier',
    );
    expect(mapped.affiliateUrl).toBe('https://brand.example/shirt');
    expect(mapProduct(productRow(), 'Atelier').affiliateUrl).toBeNull();
  });
});
