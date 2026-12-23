import { adminCanMoveOrder, brandCanMoveOrder, refundAction } from '../ordersApi';
import type { PaymentStatus, ProductOrderStatus } from '@/lib/database.types';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

const order = (status: ProductOrderStatus, paymentStatus: PaymentStatus = 'paid') => ({ status, paymentStatus });

describe('order rules', () => {
  it('brands go forward, never back', () => {
    expect(brandCanMoveOrder(order('confirmed'), 'shipped')).toBe(true);
    expect(brandCanMoveOrder(order('confirmed'), 'delivered')).toBe(true);
    expect(brandCanMoveOrder(order('shipped'), 'confirmed')).toBe(false);
    expect(brandCanMoveOrder(order('delivered'), 'delivered')).toBe(false);
    expect(brandCanMoveOrder(order('cancelled', 'refunded'), 'shipped')).toBe(false);
  });

  it('a paid order is only cancelled with a refund', () => {
    expect(brandCanMoveOrder(order('confirmed'), 'cancelled')).toBe(false);
    expect(brandCanMoveOrder(order('pending', 'before_payments'), 'cancelled')).toBe(true);
    expect(brandCanMoveOrder(order('shipped', 'before_payments'), 'cancelled')).toBe(false);
    expect(adminCanMoveOrder(order('delivered'), 'returned')).toBe(false);
    expect(adminCanMoveOrder(order('delivered'), 'shipped')).toBe(true);
    expect(adminCanMoveOrder(order('cancelled', 'refunding'), 'confirmed')).toBe(false);
  });

  it('shoppers and brands can cancel until it ships, admins can also return it', () => {
    expect(refundAction(order('confirmed'), 'shopper')).toBe('cancel');
    expect(refundAction(order('shipped'), 'shopper')).toBeNull();
    expect(refundAction(order('shipped'), 'brand')).toBeNull();
    expect(refundAction(order('shipped'), 'admin')).toBe('cancel');
    expect(refundAction(order('delivered'), 'admin')).toBe('return');
    expect(refundAction(order('returned', 'refund_failed'), 'admin')).toBe('return');
    expect(refundAction(order('returned', 'refunded'), 'admin')).toBeNull();
    expect(refundAction(order('pending', 'before_payments'), 'shopper')).toBeNull();
  });
});
