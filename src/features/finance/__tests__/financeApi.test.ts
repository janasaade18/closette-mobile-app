import { dollars, financeOrdersCsv, financeWindow, monthWindow, parseDollars, sumMoney, type BrandMoney } from '../financeApi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('finance', () => {
  it('reads and writes dollars without losing a cent', () => {
    expect(parseDollars('$1,045.50')).toBe(104550);
    expect(parseDollars('0.07')).toBe(7);
    expect(parseDollars('45')).toBe(4500);
    expect(parseDollars('0')).toBeNull();
    expect(parseDollars('-5')).toBeNull();
    expect(parseDollars('4.555')).toBeNull();
    expect(dollars(104550)).toBe('$1,045.50');
    expect(dollars(-4500)).toBe('−$45.00');
  });

  it('months follow each other without gaps, also across a year', () => {
    const now = new Date(2027, 0, 10, 12);
    expect(monthWindow(1, now).to).toBe(monthWindow(0, now).from);
    expect(monthWindow(1, now).label).toBe('December 2026');
    expect(financeWindow('all', now)).toEqual({ from: null, to: null });
  });

  it('sales minus refunds is what everyone got', () => {
    const row = {
      sales: 23000, refunds: 5000, commission: 1800, pending: 7200, onHold: 4500, ready: 0, paidOut: 4500,
    } as BrandMoney;
    const total = sumMoney([row, row]);
    expect(total.sales - total.refunds).toBe(total.commission + total.owed + total.paidOut);
  });

  it('a product name can not run as a formula in Excel', () => {
    const csv = financeOrdersCsv([
      {
        id: '1', brandName: 'B', productName: '=HYPERLINK("x")', size: '39', quantity: 1, source: 'Shop',
        paidAt: '2026-12-23T10:00:00Z', total: 5000, rate: 10, commission: 500, brandShare: 4500,
        status: 'ready', hasProblem: false,
      },
    ]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")",EU 39,1,Shop,50.00,10,5.00,45.00,Ready to pay`);
  });
});
