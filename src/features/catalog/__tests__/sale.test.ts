/// <reference types="jest" />

import {
  effectivePrice,
  isOnSale,
  isSaleScheduled,
  saleDay,
  validateSaleInput,
} from '@/features/catalog/sale';

const baseProduct = {
  price: 100,
  salePrice: 75,
  saleStartsAt: '2026-12-20T00:00:00.000Z',
  saleEndsAt: '2026-12-25T23:59:59.999Z',
};

describe('sale helpers', () => {
  it('returns true only between start and end timestamps', () => {
    expect(isOnSale(baseProduct, new Date('2026-12-19T23:59:59.000Z'))).toBe(false);
    expect(isOnSale(baseProduct, new Date('2026-12-22T12:00:00.000Z'))).toBe(true);
    expect(isOnSale(baseProduct, new Date('2026-12-26T00:00:00.000Z'))).toBe(false);
  });

  it('identifies scheduled sales before start date', () => {
    expect(isSaleScheduled(baseProduct, new Date('2026-12-19T12:00:00.000Z'))).toBe(true);
    expect(isSaleScheduled(baseProduct, new Date('2026-12-22T12:00:00.000Z'))).toBe(false);
  });

  it('uses salePrice only while active', () => {
    expect(effectivePrice(baseProduct, new Date('2026-12-22T12:00:00.000Z'))).toBe(75);
    expect(effectivePrice(baseProduct, new Date('2026-12-27T12:00:00.000Z'))).toBe(100);
  });

  it('refuses sale price equal to or above regular price and bad dates', () => {
    expect(
      validateSaleInput({
        regularPrice: 100,
        salePriceText: '100',
        saleStartsAtText: '2026-12-20',
        saleEndsAtText: '2026-12-25',
      }).ok,
    ).toBe(false);

    expect(
      validateSaleInput({
        regularPrice: 100,
        salePriceText: '120',
        saleStartsAtText: '2026-12-20',
        saleEndsAtText: '2026-12-25',
      }).ok,
    ).toBe(false);

    expect(
      validateSaleInput({
        regularPrice: 100,
        salePriceText: '80',
        saleStartsAtText: '2026-12-25',
        saleEndsAtText: '2026-12-20',
      }).ok,
    ).toBe(false);

    const valid = validateSaleInput({
      regularPrice: 100,
      salePriceText: '80',
      saleStartsAtText: '2026-12-20',
      saleEndsAtText: '2026-12-25',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.salePrice).toBe(80);
    }
  });

  it('runs whole days on the brand’s own clock', () => {
    const sale = validateSaleInput({
      regularPrice: 100,
      salePriceText: '80',
      saleStartsAtText: '2026-12-20',
      saleEndsAtText: '2026-12-20',
    });
    if (!sale.ok) throw new Error(sale.error);
    expect(new Date(sale.saleStartsAt!).getTime()).toBe(new Date(2026, 11, 20).getTime());
    expect(new Date(sale.saleEndsAt!).getTime()).toBe(new Date(2026, 11, 21).getTime() - 1);
    // Opening the product again shows the same days.
    expect(saleDay(sale.saleStartsAt)).toBe('2026-12-20');
    expect(saleDay(sale.saleEndsAt)).toBe('2026-12-20');
  });

  it('still shows the right days for sales saved before', () => {
    expect(saleDay('2026-12-20T00:00:00.000Z')).toBe('2026-12-20');
    expect(saleDay('2026-12-25T23:59:59.999Z')).toBe('2026-12-25');
    expect(saleDay(null)).toBe('');
  });
});
