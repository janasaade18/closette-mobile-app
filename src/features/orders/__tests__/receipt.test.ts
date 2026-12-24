import type { OrderWithDetails } from '../ordersApi';
import { buildReceipt } from '../receipt';

const payment = { id: '1a2b3c4d-0000-4000-8000-000000000000', paidAt: '2026-12-25T10:00:00Z', totalCents: 12999 };
const order = (over: Partial<OrderWithDetails>) =>
  ({ checkoutId: payment.id, brandName: 'Atelier', productName: 'Shirt', paymentStatus: 'paid', ...over }) as OrderWithDetails;
const shirt = order({ id: 'a', totalAmount: 49.99 });
const boots = order({ id: 'b', brandName: 'Cedar', productName: 'Boots', totalAmount: 80 });

describe('buildReceipt', () => {
  it('lists every order of the payment and nothing else', () => {
    const other = order({ id: 'c', checkoutId: 'another', totalAmount: 10 });
    const receipt = buildReceipt(payment, [boots, other, shirt]);
    expect(receipt?.orders.map((o) => o.id)).toEqual(['a', 'b']);
    expect(receipt?.number).toBe('CL-1A2B3C4D');
    expect(receipt?.refundedCents).toBe(0);
  });

  it('counts a refund only once it is done', () => {
    const refunding = { ...boots, paymentStatus: 'refunding' as const };
    expect(buildReceipt(payment, [shirt, refunding])?.refundedCents).toBe(0);
    const refunded = { ...boots, paymentStatus: 'refunded' as const };
    expect(buildReceipt(payment, [shirt, refunded])?.refundedCents).toBe(8000);
  });

  it('shows nothing when an order is missing', () => {
    expect(buildReceipt(payment, [shirt])).toBeNull();
  });
});
