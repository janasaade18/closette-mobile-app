/// <reference types="jest" />

import { fetchFeaturedProducts, mapProduct, setProductFeatured } from '@/features/catalog/api';
import { canFeatureMore } from '@/features/catalog/featured';
import type { BrandProductRow } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: jest.fn(),
    storage: {
      from: jest.fn(() => ({
        getPublicUrl: (path: string) => ({ data: { publicUrl: `https://cdn.example/${path}` } }),
      })),
    },
  },
}));

const fromMock = supabase.from as jest.Mock;

function productRow(overrides: Partial<BrandProductRow> = {}): BrandProductRow {
  return {
    id: 'prod-1',
    brand_id: 'brand-1',
    name: 'Linen shirt',
    description: 'Soft linen',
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

function chain(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  const self = () => builder;
  for (const method of ['select', 'eq', 'or', 'order', 'limit', 'update']) {
    builder[method] = jest.fn(self);
  }
  builder.single = jest.fn(async () => result);
  builder.then = (resolve: (value: typeof result) => unknown, reject?: (reason: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return builder;
}

describe('featured products', () => {
  beforeEach(() => {
    fromMock.mockReset();
  });

  test('mapProduct maps is_featured and featured_at', () => {
    const mapped = mapProduct(
      productRow({ is_featured: true, featured_at: '2026-12-01T12:00:00Z' }),
      'Atelier',
    );
    expect(mapped.isFeatured).toBe(true);
    expect(mapped.featuredAt).toBe('2026-12-01T12:00:00Z');

    const plain = mapProduct(productRow(), 'Atelier');
    expect(plain.isFeatured).toBe(false);
    expect(plain.featuredAt).toBeNull();
  });

  test('setProductFeatured turns featured_limit_reached into a shopper-facing message', async () => {
    fromMock.mockReturnValue(
      chain({
        data: null,
        error: { message: 'featured_limit_reached', code: 'P0001' },
      }),
    );

    await expect(setProductFeatured('prod-1', true)).rejects.toThrow('Unfeature one to feature this.');
  });

  test('fetchFeaturedProducts drops products with no image', async () => {
    fromMock.mockReturnValue(
      chain({
        data: [
          { ...productRow({ id: 'with-image', image_url: 'https://cdn.example/keep.jpg' }), brands: { name: 'Atelier' } },
          { ...productRow({ id: 'no-image', image_url: null, image_path: null }), brands: { name: 'Atelier' } },
        ],
        error: null,
      }),
    );

    const products = await fetchFeaturedProducts();
    expect(products.map((product) => product.id)).toEqual(['with-image']);
  });

  test('canFeatureMore allows featuring until the limit', () => {
    expect(canFeatureMore(0)).toBe(true);
    expect(canFeatureMore(3)).toBe(true);
    expect(canFeatureMore(4)).toBe(false);
    expect(canFeatureMore(5)).toBe(false);
  });
});
