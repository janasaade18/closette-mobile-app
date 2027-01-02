/// <reference types="jest" />

import { parseSheetRow, sheetDay, templateRows } from '../importRows';

const row = (extra: Record<string, unknown>) =>
  parseSheetRow({ name: 'Linen dress', price: 90, category: 'Dresses', ...extra }, 2);

describe('importing products from Excel', () => {
  it('accepts every row of its own template', () => {
    const rows = templateRows().map((item, index) => parseSheetRow(item, index + 2));
    expect(rows.map((item) => item.error)).toEqual([null, null]);
    expect(rows[0]!.saleStartsAt).toBeTruthy();
    expect(rows[1]!.saleStartsAt).toBeNull();
  });

  it('reads the dates Excel stores as numbers', () => {
    expect(sheetDay('46388')).toBe('2027-01-01');
    expect(sheetDay('2027-01-01')).toBe('2027-01-01');
    expect(sheetDay('')).toBe('');
  });

  it('marks a row the database would refuse, instead of losing the whole file', () => {
    expect(row({ sale_price: 70 }).error).toMatch(/start date/);
    expect(row({ sale_price: 95, sale_start: '2027-01-01', sale_end: '2027-01-10' }).error).toMatch(/lower/);
    expect(row({ sale_price: 70, sale_start: 46388, sale_end: 46398 }).error).toBeNull();
    expect(row({}).error).toBeNull();
  });

  it('reads the fit of clothes, and allows none', () => {
    expect(row({ fit: 'Oversized' })).toMatchObject({ fit: 'oversized', error: null });
    expect(row({})).toMatchObject({ fit: null, error: null });
    expect(row({ category: 'Shoes', fit: 'fitted' }).fit).toBeNull();
    expect(row({ fit: 'baggy' }).error).toMatch(/Invalid fit/);
  });
});
