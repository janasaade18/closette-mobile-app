/// <reference types="jest" />

import {
  mergeCorrectedFields,
  normalizeStyleTags,
  parseGender,
  parseSizesColumn,
  parseStylesColumn,
  styleLabelToTag,
  validateSize,
} from '../productAttributes';

describe('style tags mapping', () => {
  it('maps "Smart casual" to "polished"', () => {
    expect(styleLabelToTag('Smart casual')).toBe('polished');
    expect(styleLabelToTag('smart casual')).toBe('polished');
    expect(styleLabelToTag('polished')).toBe('polished');
  });

  it('normalizes style tag lists and deduplicates', () => {
    expect(normalizeStyleTags(['Minimal', 'Smart casual', 'Y2K', 'polished'])).toEqual([
      'minimal',
      'polished',
      'y2k',
    ]);
  });

  it('parses comma-separated styles column and reports invalid entries', () => {
    expect(parseStylesColumn('Minimal, Smart casual, Vintage')).toEqual({
      tags: ['minimal', 'polished', 'vintage'],
      invalid: [],
    });
    expect(parseStylesColumn('Smart casual, SpaceCore')).toEqual({
      tags: ['polished'],
      invalid: ['SpaceCore'],
    });
  });
});

describe('sizes validation', () => {
  it('accepts XS–XL for clothing categories and rejects shoe sizes or out-of-range', () => {
    for (const s of ['XS', 's', 'M', 'l', 'XL']) {
      expect(validateSize(s, 'Tops')).toBe(s.toUpperCase());
    }
    expect(validateSize('XXL', 'Tops')).toBeNull();
    expect(validateSize('EU 39', 'Dresses')).toBeNull();
    expect(validateSize('39', 'Bottoms')).toBeNull();
  });

  it('accepts EU 35–46 including half sizes for Shoes and rejects others', () => {
    expect(validateSize('35', 'Shoes')).toBe('EU 35');
    expect(validateSize('38.5', 'Shoes')).toBe('EU 38.5');
    expect(validateSize('EU 40', 'Shoes')).toBe('EU 40');
    expect(validateSize('eu 45.5', 'Shoes')).toBe('EU 45.5');
    expect(validateSize('EU 46', 'Shoes')).toBe('EU 46');

    expect(validateSize('34.5', 'Shoes')).toBeNull();
    expect(validateSize('46.5', 'Shoes')).toBeNull();
    expect(validateSize('39.2', 'Shoes')).toBeNull();
    expect(validateSize('M', 'Shoes')).toBeNull();
  });

  it('parses comma-separated sizes column per category', () => {
    expect(parseSizesColumn('XS, M, XL', 'Tops')).toEqual({
      sizes: ['XS', 'M', 'XL'],
      invalid: [],
    });
    expect(parseSizesColumn('38, EU 39.5, 48', 'Shoes')).toEqual({
      sizes: ['EU 38', 'EU 39.5'],
      invalid: ['48'],
    });
  });
});

describe('gender parsing', () => {
  it('accepts women, men, unisex and rejects others', () => {
    expect(parseGender('Women')).toEqual({ value: 'women', invalid: false });
    expect(parseGender('men')).toEqual({ value: 'men', invalid: false });
    expect(parseGender('UNISEX')).toEqual({ value: 'unisex', invalid: false });
    expect(parseGender('')).toEqual({ value: null, invalid: false });
    expect(parseGender('kids')).toEqual({ value: null, invalid: true });
  });
});

describe('mergeCorrectedFields', () => {
  it('adds changed detected fields and never removes previously corrected fields', () => {
    const initial = { subcategory: 'shirt', primaryColor: 'white', pattern: 'solid' };
    const next = { subcategory: 'blouse', primaryColor: 'white', pattern: 'striped' };
    expect(mergeCorrectedFields(['primary_color'], initial, next)).toEqual([
      'primary_color',
      'subcategory',
      'pattern',
    ]);
  });
});
