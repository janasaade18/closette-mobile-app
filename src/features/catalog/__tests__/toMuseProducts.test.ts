/// <reference types="jest" />

jest.mock('@/lib/supabase', () => ({
  supabase: {},
}));

import { toMuseProducts } from '../api';
import type { CatalogProduct } from '../types';

function makeProduct(overrides: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: 'prod-1',
    brandId: 'brand-1',
    brandName: 'Test Brand',
    name: 'Linen Shirt',
    description: null,
    price: 65,
    category: 'Tops',
    imagePath: null,
    imageUrl: 'https://example.com/shirt.jpg',
    subcategory: 'shirt',
    primaryColor: 'white',
    secondaryColors: [],
    formality: null,
    gender: 'women',
    styleTags: [],
    sizes: ['S', 'M'],
    correctedFields: [],
    pattern: 'solid',
    fit: 'oversized',
    temperatureMinC: 10,
    temperatureMaxC: 30,
    isActive: true,
    isFeatured: false,
    featuredAt: null,
    salePrice: null,
    saleStartsAt: null,
    saleEndsAt: null,
    hiddenByAdmin: false,
    hiddenReason: null,
    hiddenBy: null,
    hiddenAt: null,
    outOfStock: false,
    photoStatus: 'approved',
    photoReasons: [],
    photoTips: [],
    photoCheckedAt: null,
    photoCheckRequested: false,
    updatedAt: '2026-12-23T00:00:00Z',
    ...overrides,
  };
}

describe('toMuseProducts', () => {
  it('does not add product.category as a style_tag when styleTags is empty', () => {
    const [mapped] = toMuseProducts([makeProduct({ category: 'Tops', styleTags: [] })]);
    expect(mapped.style_tags).toEqual([]);
  });

  it('sends only the brand styleTags normalized and deduplicated', () => {
    const [mapped] = toMuseProducts([
      makeProduct({
        category: 'Shoes',
        styleTags: ['Minimal', 'polished', 'minimal'],
      }),
    ]);
    expect(mapped.style_tags).toEqual(['minimal', 'polished']);
    expect(mapped.style_tags).not.toContain('shoes');
  });

  it('never sends jewelry or a bag as a top', () => {
    const muse = (overrides: Partial<CatalogProduct>) => {
      const [mapped] = toMuseProducts([makeProduct(overrides)]);
      return [mapped.category, mapped.subcategory];
    };
    expect(muse({ category: 'Accessories', subcategory: 'necklace' })).toEqual(['accessories', 'necklace']);
    expect(muse({ category: 'Accessories', subcategory: null, name: 'Gold hoops' })).toEqual(['accessories', 'earrings']);
    expect(muse({ category: 'Accessories', subcategory: null, name: 'Silver watch' })).toEqual([
      'accessories',
      'other-accessories',
    ]);
    expect(muse({ category: 'Jewelry', subcategory: 'shirt', name: 'Pendant' })).toEqual(['accessories', 'necklace']);
    expect(muse({ category: 'Bags', subcategory: null })).toEqual(['accessories', 'bag']);
    expect(muse({ category: 'Tops', subcategory: 'shirt' })).toEqual(['tops', 'shirt']);
  });
});
