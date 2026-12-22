import { brandCanMoveOrder } from '../ordersApi';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

describe('brandCanMoveOrder', () => {
  it('goes forward, never back', () => {
    expect(brandCanMoveOrder('pending', 'confirmed')).toBe(true);
    expect(brandCanMoveOrder('confirmed', 'delivered')).toBe(true);
    expect(brandCanMoveOrder('shipped', 'confirmed')).toBe(false);
    expect(brandCanMoveOrder('delivered', 'delivered')).toBe(false);
  });

  it('cancels only before shipping, and a cancelled order stays cancelled', () => {
    expect(brandCanMoveOrder('confirmed', 'cancelled')).toBe(true);
    expect(brandCanMoveOrder('shipped', 'cancelled')).toBe(false);
    expect(brandCanMoveOrder('cancelled', 'pending')).toBe(false);
  });
});
