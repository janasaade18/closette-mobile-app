/// <reference types="jest" />

import { hasFit, readFit } from '../fit';

describe('hasFit', () => {
  it('asks for clothes, in closet and shop words', () => {
    for (const category of ['tops', 'bottoms', 'one-piece', 'outerwear', 'Tops', 'Dresses']) {
      expect(hasFit(category)).toBe(true);
    }
  });

  it('does not ask for shoes, accessories or a piece without a category', () => {
    for (const category of ['footwear', 'Shoes', 'accessories', 'Bags', 'Jewelry', '', null, undefined]) {
      expect(hasFit(category)).toBe(false);
    }
  });
});

describe('readFit', () => {
  it('reads the three fits and nothing else', () => {
    expect(readFit(' Oversized ')).toBe('oversized');
    expect(readFit('fitted')).toBe('fitted');
    expect(readFit('baggy')).toBeNull();
    expect(readFit(null)).toBeNull();
  });
});
