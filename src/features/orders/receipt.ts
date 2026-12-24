import type { OrderWithDetails } from '@/features/orders/ordersApi';

/** One payment. It can cover several orders, one for each product and size. */
export type Payment = { id: string; paidAt: string; totalCents: number };

export type Receipt = {
  number: string;
  paidAt: string;
  totalCents: number;
  refundedCents: number;
  orders: OrderWithDetails[];
};

const cents = (amount: number) => Math.round(amount * 100);

/** Null when we don't have every order of the payment, because the lines wouldn't add up. */
export function buildReceipt(payment: Payment, orders: OrderWithDetails[]): Receipt | null {
  const mine = orders
    .filter((order) => order.checkoutId === payment.id)
    .sort((a, b) => a.brandName.localeCompare(b.brandName) || a.productName.localeCompare(b.productName));
  if (mine.reduce((sum, order) => sum + cents(order.totalAmount), 0) !== payment.totalCents) return null;
  return {
    number: `CL-${payment.id.slice(0, 8).toUpperCase()}`,
    paidAt: payment.paidAt,
    totalCents: payment.totalCents,
    refundedCents: mine
      .filter((order) => order.paymentStatus === 'refunded')
      .reduce((sum, order) => sum + cents(order.totalAmount), 0),
    orders: mine,
  };
}
