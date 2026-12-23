/// <reference types="jest" />

import {
  analyticsDateWindow,
  buildAnalyticsCsv,
  conversionRate,
  formatConversion,
  summarizeProductStats,
  type ProductStatRow,
} from '@/features/brands/analyticsApi';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: jest.fn(),
    storage: {
      from: jest.fn(() => ({
        getPublicUrl: (path: string) => ({
          data: { publicUrl: `https://cdn.example/${path}` },
        }),
      })),
    },
  },
}));

const sampleRows: ProductStatRow[] = [
  {
    productId: 'p1',
    productName: 'Linen Shirt, White',
    category: 'Tops',
    isActive: true,
    isFeatured: true,
    imageUrl: null,
    views: 100,
    cartAdds: 30,
    ordersPlaced: 18,
    ordersPaid: 15,
    tryOns: 8,
    museSuggestions: 22,
    conversion: 0.15,
  },
  {
    productId: 'p2',
    productName: 'Leather "Biker" Jacket',
    category: 'Outerwear',
    isActive: false,
    isFeatured: false,
    imageUrl: null,
    views: 0,
    cartAdds: 0,
    ordersPlaced: 0,
    ordersPaid: 0,
    tryOns: 0,
    museSuggestions: 3,
    conversion: 0,
  },
];

describe('analyticsApi helpers', () => {
  it('computes conversion safely when views is 0', () => {
    expect(conversionRate(5, 0)).toBe(0);
    expect(formatConversion(5, 0)).toBe('0.0%');
    expect(formatConversion(15, 100)).toBe('15.0%');
  });

  it('builds consistent 7d, 30d, and all-time windows', () => {
    const fixed = new Date('2026-12-22T12:00:00.000Z');
    const w30 = analyticsDateWindow('30d', fixed);
    expect(w30.from).toBe('2026-11-23T00:00:00.000Z');
    expect(w30.to).toBe('2026-12-22T23:59:59.999Z');

    const w7 = analyticsDateWindow('7d', fixed);
    expect(w7.from).toBe('2026-12-16T00:00:00.000Z');

    const wAll = analyticsDateWindow('all', fixed);
    expect(wAll.from).toBeNull();
  });

  it('summarizes live products and totals', () => {
    const summary = summarizeProductStats(sampleRows);
    expect(summary.productsLive).toBe(1);
    expect(summary.views).toBe(100);
    expect(summary.ordersPaid).toBe(15);
    expect(summary.tryOns).toBe(8);
    expect(summary.museSuggestions).toBe(25);
    expect(summary.hasActivity).toBe(true);
  });

  it('exports RFC-4180 escaped CSV', () => {
    const csv = buildAnalyticsCsv(sampleRows);
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe(
      'Product,Category,Status,Views,Added to cart,Orders placed,Paid,Views that became paid orders,Try-ons,Muse suggestions',
    );
    expect(lines[1]).toBe('"Linen Shirt, White",Tops,Live,100,30,18,15,15.0%,8,22');
    expect(lines[2]).toBe(
      '"Leather ""Biker"" Jacket",Outerwear,Hidden,0,0,0,0,0.0%,0,3',
    );
  });
});
