/// <reference types="jest" />

import { inMySize, sizeFit, sizeKind, sortBySizeFit, type SizeFit } from '../sizeFit';

describe('sizeKind', () => {
  it('maps clothing categories to top or bottom and non-clothing to null', () => {
    expect(sizeKind({ category: 'Tops' })).toBe('top');
    expect(sizeKind({ category: 'Outerwear' })).toBe('top');
    expect(sizeKind({ category: 'Dresses' })).toBe('top');
    expect(sizeKind({ category: 'Bottoms' })).toBe('bottom');
    expect(sizeKind({ category: 'Shoes' })).toBeNull();
    expect(sizeKind({ category: 'Bags' })).toBeNull();
    expect(sizeKind({ category: 'Accessories' })).toBeNull();
    expect(sizeKind({ category: 'Jewelry' })).toBeNull();
    expect(sizeKind({ category: 'Unknown' })).toBeNull();
  });

  it('falls back on subcategory when category is missing (case-insensitive)', () => {
    expect(sizeKind({ category: null, subcategory: 'jeans' })).toBe('bottom');
    expect(sizeKind({ category: '', subcategory: 'Skirt' })).toBe('bottom');
    expect(sizeKind({ category: undefined, subcategory: 'dress' })).toBe('top');
    expect(sizeKind({ category: null, subcategory: 'HOODIE' })).toBe('top');
    expect(sizeKind({ category: null, subcategory: 'sneakers' })).toBeNull();
  });
});

describe('sizeFit', () => {
  it('matches top_size for Tops, Dresses, and Outerwear', () => {
    const profile = { top_size: 'M', bottom_size: 'L' };
    expect(sizeFit({ category: 'Tops', sizes: ['S', 'M'] }, profile)).toBe('fits');
    expect(sizeFit({ category: 'Tops', sizes: ['L'] }, profile)).toBe('not_in_size');
    expect(sizeFit({ category: 'Dresses', sizes: ['M', 'L'] }, profile)).toBe('fits');
    expect(sizeFit({ category: 'Dresses', sizes: ['XS'] }, profile)).toBe('not_in_size');
    expect(sizeFit({ category: 'Outerwear', sizes: ['M'] }, profile)).toBe('fits');
    expect(sizeFit({ category: 'Outerwear', sizes: ['S'] }, profile)).toBe('not_in_size');
  });

  it('matches bottom_size for Bottoms', () => {
    const profile = { top_size: 'M', bottom_size: 'L' };
    expect(sizeFit({ category: 'Bottoms', sizes: ['L', 'XL'] }, profile)).toBe('fits');
    expect(sizeFit({ category: 'Bottoms', sizes: ['M'] }, profile)).toBe('not_in_size');
  });

  it('returns null for Shoes, missing product sizes, or missing profile size', () => {
    expect(sizeFit({ category: 'Shoes', sizes: ['EU 39', 'EU 40'] }, { top_size: 'M', bottom_size: 'M' })).toBeNull();
    expect(sizeFit({ category: 'Tops', sizes: [] }, { top_size: 'M', bottom_size: 'M' })).toBeNull();
    expect(sizeFit({ category: 'Tops', sizes: ['M'] }, { top_size: null, bottom_size: 'M' })).toBeNull();
    expect(sizeFit({ category: 'Tops', sizes: ['M'] }, null)).toBeNull();
  });

  it('matches sizes case-insensitively and ignores surrounding whitespace', () => {
    expect(sizeFit({ category: 'Tops', sizes: ['M'] }, { top_size: ' m ' })).toBe('fits');
    expect(sizeFit({ category: 'Tops', sizes: [' m '] }, { top_size: 'M' })).toBe('fits');
  });
});

describe('sortBySizeFit', () => {
  it('orders fits -> null -> not_in_size stably and never removes any item', () => {
    const items: Array<{ id: string; fit: SizeFit }> = [
      { id: 'n1', fit: 'not_in_size' },
      { id: 'u1', fit: null },
      { id: 'f1', fit: 'fits' },
      { id: 'n2', fit: 'not_in_size' },
      { id: 'f2', fit: 'fits' },
      { id: 'u2', fit: null },
    ];

    const sorted = sortBySizeFit(items, (item) => item.fit);

    expect(sorted).toHaveLength(items.length);
    expect(sorted.map((item) => item.id)).toEqual(['f1', 'f2', 'u1', 'u2', 'n1', 'n2']);
  });
});

describe('inMySize', () => {
  const top = { id: 'top', category: 'Tops', sizes: ['S', 'M'] };
  const jeans = { id: 'jeans', category: 'Bottoms', sizes: ['M'] };
  const shoes = { id: 'shoes', category: 'Shoes', sizes: ['38'] };
  const noSizes = { id: 'no-sizes', category: 'Tops', sizes: [] };
  const all = [top, jeans, shoes, noSizes];
  const ids = (products: { id: string }[]) => products.map((product) => product.id);

  it('checks tops and bottoms against their own size', () => {
    expect(ids(inMySize(all, { top_size: 'M', bottom_size: 'L' }))).toEqual(['top', 'shoes', 'no-sizes']);
    expect(ids(inMySize(all, { top_size: 'L', bottom_size: 'M' }))).toEqual(['jeans', 'shoes', 'no-sizes']);
  });

  it('keeps everything for someone who gave no sizes', () => {
    expect(ids(inMySize(all, { top_size: null, bottom_size: null }))).toEqual(ids(all));
    expect(ids(inMySize(all, null))).toEqual(ids(all));
  });
});
