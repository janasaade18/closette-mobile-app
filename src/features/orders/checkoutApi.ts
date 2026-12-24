import { invokeFunction } from '@/features/auth/functions';
import { sizeLabel } from '@/features/shop/sizeLabel';
import type { OrderSource } from '@/lib/database.types';

type ItemProblem = {
  product_id: string;
  size: string | null;
  name: string;
  problem: 'unavailable' | 'out_of_stock' | 'no_price' | 'size_needed' | 'size_unavailable';
};

type CreateReply = {
  checkoutId?: string;
  clientSecret?: string;
  publishableKey?: string;
  problems?: ItemProblem[];
  priceChanged?: boolean;
  alreadyPaying?: string;
};

export type CheckoutStart =
  | { kind: 'open'; checkoutId: string; clientSecret: string; publishableKey: string }
  /** Nothing was charged. One line for each item that can't be bought. */
  | { kind: 'problems'; messages: string[] }
  | { kind: 'price_changed' }
  /** A payment made a moment ago is still being confirmed. */
  | { kind: 'already_paying'; checkoutId: string };

/**
 * paid: confirmed. confirming: the bank is still working on it.
 * open: not paid, it can still be paid. closed: the payment was cancelled.
 */
export type CheckoutStatus = 'paid' | 'confirming' | 'open' | 'closed';

export function problemMessage(item: Pick<ItemProblem, 'name' | 'size' | 'problem'>): string {
  switch (item.problem) {
    case 'out_of_stock':
      return `${item.name} is out of stock.`;
    case 'size_needed':
      return `Choose a size for ${item.name}.`;
    case 'size_unavailable':
      return `${item.name} is no longer available in ${item.size ? sizeLabel(item.size) : 'this size'}.`;
    default:
      return `${item.name} is no longer available.`;
  }
}

/** Creates the unpaid orders and one Stripe payment for the whole cart. */
export async function createCheckout(input: {
  items: { productId: string; size: string | null; quantity: number; source: OrderSource | null }[];
  customer: { name: string; phone: string; location: string; notes: string };
  /** What the cart shows. The server refuses to charge anything else. */
  expectedCents: number;
}): Promise<CheckoutStart> {
  const reply = await invokeFunction<CreateReply>('create-checkout', {
    items: input.items.map((item) => ({
      product_id: item.productId,
      size: item.size,
      quantity: item.quantity,
      source: item.source,
    })),
    customer: input.customer,
    expectedCents: input.expectedCents,
  });
  if (reply.problems) return { kind: 'problems', messages: reply.problems.map(problemMessage) };
  if (reply.priceChanged) return { kind: 'price_changed' };
  if (reply.alreadyPaying) return { kind: 'already_paying', checkoutId: reply.alreadyPaying };
  if (!reply.checkoutId || !reply.clientSecret || !reply.publishableKey) {
    throw new Error('Could not start the payment. Nothing was charged.');
  }
  return {
    kind: 'open',
    checkoutId: reply.checkoutId,
    clientSecret: reply.clientSecret,
    publishableKey: reply.publishableKey,
  };
}

export async function fetchCheckoutStatus(checkoutId: string): Promise<CheckoutStatus> {
  const reply = await invokeFunction<{ status: CheckoutStatus }>('checkout-status', { checkoutId });
  return reply.status;
}

/**
 * Asks until the server says paid, which is usually the first answer. A payment
 * that is still open means the person closed Stripe's form without paying.
 */
export async function waitForPayment(
  checkoutId: string,
  {
    check = fetchCheckoutStatus,
    pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
    tries = 20,
  }: {
    check?: (id: string) => Promise<CheckoutStatus>;
    pause?: (ms: number) => Promise<void>;
    tries?: number;
  } = {},
): Promise<CheckoutStatus> {
  let last: CheckoutStatus = 'confirming';
  for (let i = 0; i < tries; i += 1) {
    if (i > 0) await pause(1500);
    // A lost connection is not an answer: keep asking.
    const status = await check(checkoutId).catch(() => 'confirming' as const);
    if (status === 'paid' || status === 'closed') return status;
    // Asked twice, because the form can close a moment before Stripe is done.
    if (status === 'open' && last === 'open') return 'open';
    last = status;
  }
  return last;
}
