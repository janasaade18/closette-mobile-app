import { invokeFunction } from '@/features/auth/functions';
import { SOURCE_LABELS } from '@/features/brands/analyticsApi';
import { sizeLabel } from '@/features/shop/sizeLabel';
import type {
  BrandStatementRpcRow,
  FinanceByBrandRpcRow,
  FinanceOrderRpcRow,
  PayoutRow,
  StripeStatus,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

/** Money is in cents everywhere here, and only turned into dollars to show it. */
export type BrandMoney = {
  brandId: string;
  brandName: string;
  rate: number;
  stripeStatus: StripeStatus;
  paused: boolean;
  orders: number;
  sales: number;
  refunds: number;
  commission: number;
  pending: number;
  onHold: number;
  ready: number;
  paidOut: number;
};

export type MoneyStatus = FinanceOrderRpcRow['money_status'];

export type FinanceOrder = {
  id: string;
  brandName: string;
  productName: string;
  size: string | null;
  quantity: number;
  source: string;
  paidAt: string;
  total: number;
  rate: number;
  commission: number;
  brandShare: number;
  status: MoneyStatus;
  hasProblem: boolean;
};

export type Statement = {
  opening: number;
  sales: number;
  refunds: number;
  payouts: number;
  closing: number;
};

export type ManualMethod = 'bank_transfer' | 'cash' | 'other';

export const MONEY_STATUS_LABELS: Record<MoneyStatus, string> = {
  pending: 'Pending',
  on_hold: 'On hold',
  ready: 'Ready to pay',
  paid_out: 'Paid out',
  refunded: 'Refunded',
  owes_closette: 'Taken from next payout',
};

export const METHOD_LABELS: Record<PayoutRow['method'], string> = {
  stripe: 'Stripe',
  bank_transfer: 'Bank transfer',
  cash: 'Cash',
  other: 'Other',
  deducted: 'Taken back for a refund',
};

export const STRIPE_LABELS: Record<StripeStatus, string> = {
  not_connected: 'Not connected',
  details_needed: 'More details needed',
  ready: 'Ready',
};

export function dollars(cents: number): string {
  const amount = Math.abs(cents) / 100;
  const text = amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${cents < 0 ? '−' : ''}$${text}`;
}

/** "45", "45.5" or "$1,045.50" in cents. Null when it isn't an amount above zero. */
export function parseDollars(raw: string): number | null {
  const text = raw.trim().replace(/[$,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const cents = Math.round(Number(text) * 100);
  return cents > 0 ? cents : null;
}

export type FinanceRange = 'month' | 'last_month' | 'all';

export const FINANCE_RANGES: { id: FinanceRange; label: string }[] = [
  { id: 'month', label: 'This month' },
  { id: 'last_month', label: 'Last month' },
  { id: 'all', label: 'All time' },
];

/** From the first moment of a month to the first moment of the next, on this computer's clock. */
export function monthWindow(monthsAgo: number, now = new Date()): { from: string; to: string; label: string } {
  const start = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
  const end = new Date(now.getFullYear(), now.getMonth() - monthsAgo + 1, 1);
  return {
    from: start.toISOString(),
    to: end.toISOString(),
    label: start.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
  };
}

export function financeWindow(range: FinanceRange, now = new Date()): { from: string | null; to: string | null } {
  if (range === 'all') return { from: null, to: null };
  return monthWindow(range === 'month' ? 0 : 1, now);
}

const n = (value: number | string | null | undefined) => Number(value) || 0;

export async function fetchBrandMoney(
  brandId: string | null,
  win: { from: string | null; to: string | null },
): Promise<BrandMoney[]> {
  const { data, error } = await supabase.rpc('finance_by_brand', {
    p_brand_id: brandId,
    p_from: win.from,
    p_to: win.to,
  });
  if (error) throw error;
  return ((data ?? []) as FinanceByBrandRpcRow[]).map((row) => ({
    brandId: row.brand_id,
    brandName: row.brand_name,
    rate: n(row.commission_rate),
    stripeStatus: row.stripe_status,
    paused: row.payouts_paused,
    orders: n(row.order_count),
    sales: n(row.sales_cents),
    refunds: n(row.refunds_cents),
    commission: n(row.commission_cents),
    pending: n(row.pending_cents),
    onHold: n(row.on_hold_cents),
    ready: n(row.ready_cents),
    paidOut: n(row.paid_out_cents),
  }));
}

export function sumMoney(rows: BrandMoney[]) {
  return rows.reduce(
    (sum, row) => ({
      sales: sum.sales + row.sales,
      refunds: sum.refunds + row.refunds,
      commission: sum.commission + row.commission,
      owed: sum.owed + row.pending + row.onHold + row.ready,
      paidOut: sum.paidOut + row.paidOut,
    }),
    { sales: 0, refunds: 0, commission: 0, owed: 0, paidOut: 0 },
  );
}

export async function fetchFinanceOrders(
  brandId: string | null,
  win: { from: string | null; to: string | null },
): Promise<FinanceOrder[]> {
  const { data, error } = await supabase.rpc('finance_orders', {
    p_brand_id: brandId,
    p_from: win.from,
    p_to: win.to,
  });
  if (error) throw error;
  return ((data ?? []) as FinanceOrderRpcRow[]).map((row) => ({
    id: row.order_id,
    brandName: row.brand_name,
    productName: row.product_name,
    size: row.size,
    quantity: n(row.quantity),
    source: SOURCE_LABELS[row.source ?? 'other'],
    paidAt: row.paid_at,
    total: n(row.total_cents),
    rate: n(row.commission_rate),
    commission: n(row.commission_cents),
    brandShare: n(row.brand_cents),
    status: row.money_status,
    hasProblem: row.problem_status === 'open',
  }));
}

/** Brands only get their own finished payouts. Admins get everyone's, failed ones too. */
export async function fetchPayouts(brandId: string | null): Promise<PayoutRow[]> {
  let query = supabase.from('payouts').select('*').order('created_at', { ascending: false }).limit(200);
  if (brandId) query = query.eq('brand_id', brandId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as PayoutRow[];
}

export async function fetchStatement(brandId: string, win: { from: string; to: string }): Promise<Statement> {
  const { data, error } = await supabase.rpc('brand_statement', {
    p_brand_id: brandId,
    p_from: win.from,
    p_to: win.to,
  });
  if (error) throw error;
  const row = ((data ?? []) as BrandStatementRpcRow[])[0];
  return {
    opening: n(row?.opening_cents),
    sales: n(row?.sales_cents),
    refunds: n(row?.refunds_cents),
    payouts: n(row?.payouts_cents),
    closing: n(row?.closing_cents),
  };
}

export async function fetchHoldDays(): Promise<number> {
  const { data, error } = await supabase.from('payment_settings').select('hold_days').maybeSingle();
  if (error) throw error;
  return data?.hold_days ?? 3;
}

const ADMIN_ERRORS: Record<string, string> = {
  more_than_ready: 'That is more than what’s ready to pay.',
  enter_an_amount: 'Enter an amount above zero.',
  choose_a_method: 'Choose how it was paid.',
  date_not_valid: 'Choose a date that isn’t in the future.',
  rate_not_valid: 'Enter a rate from 0 to 90.',
  days_not_valid: 'Enter a number of days from 0 to 60.',
  problem_not_open: 'This problem is already closed.',
};

function check(error: { message: string } | null) {
  if (!error) return;
  const code = Object.keys(ADMIN_ERRORS).find((key) => error.message.includes(key));
  throw new Error(code ? ADMIN_ERRORS[code] : error.message);
}

export async function recordPayout(input: {
  brandId: string;
  cents: number;
  paidOn: string;
  method: ManualMethod;
  reference: string;
}) {
  const { error } = await supabase.rpc('admin_record_payout', {
    p_brand_id: input.brandId,
    p_amount_cents: input.cents,
    p_paid_on: input.paidOn,
    p_method: input.method,
    p_reference: input.reference.trim() || null,
  });
  check(error);
}

export async function setCommission(brandId: string, rate: number) {
  check((await supabase.rpc('admin_set_commission', { p_brand_id: brandId, p_rate: rate })).error);
}

export async function pausePayouts(brandId: string, paused: boolean) {
  check((await supabase.rpc('admin_pause_payouts', { p_brand_id: brandId, p_paused: paused })).error);
}

export async function setHoldDays(days: number) {
  check((await supabase.rpc('admin_set_hold_days', { p_days: days })).error);
}

/** The order was fine: the brand gets paid. */
export async function releaseProblem(orderId: string) {
  check((await supabase.rpc('admin_release_problem', { p_order_id: orderId })).error);
}

export type SendResult = { sent: number; sentCents: number; waiting: number; failed: string[] };

export function sendPayoutsNow(brandId: string): Promise<SendResult> {
  return invokeFunction<SendResult>('run-payouts', { brandId });
}

export function sendMessage(result: SendResult): string {
  const parts: string[] = [];
  if (result.sent) parts.push(`Sent ${dollars(result.sentCents)} to Stripe.`);
  if (result.failed.length) parts.push(`${result.failed.length} failed: ${result.failed[0]}`);
  if (result.waiting) parts.push(`${result.waiting} will be checked again within the hour.`);
  return parts.join(' ') || 'Nothing was ready to send.';
}

export async function fetchStripeStatus(): Promise<StripeStatus> {
  return (await invokeFunction<{ status: StripeStatus }>('stripe-connect', { action: 'status' })).status;
}

/** A link to Stripe's own form. It works once. */
export async function startStripeForm(): Promise<string> {
  return (await invokeFunction<{ url: string }>('stripe-connect', { action: 'start' })).url;
}

// ----------------------------------------------------------------- CSV

const cell = (value: string | number) => {
  const text = String(value);
  // A leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const csv = (rows: (string | number)[][]) => rows.map((row) => row.map(cell).join(',')).join('\r\n');
const plain = (cents: number) => (cents / 100).toFixed(2);

export function financeOrdersCsv(orders: FinanceOrder[]): string {
  return csv([
    ['Paid on', 'Order', 'Brand', 'Product', 'Size', 'Quantity', 'Came from', 'Price', 'Commission %', 'Commission', 'Brand share', 'Status'],
    ...orders.map((order) => [
      order.paidAt.slice(0, 10),
      order.id,
      order.brandName,
      order.productName,
      order.size ? sizeLabel(order.size) : '',
      order.quantity,
      order.source,
      plain(order.total),
      order.rate,
      plain(order.commission),
      plain(order.brandShare),
      MONEY_STATUS_LABELS[order.status],
    ]),
  ]);
}

export function brandMoneyCsv(rows: BrandMoney[]): string {
  return csv([
    ['Brand', 'Commission %', 'Orders', 'Sales', 'Refunded', 'Commission', 'Pending', 'On hold', 'Ready to pay', 'Paid out', 'Stripe'],
    ...rows.map((row) => [
      row.brandName,
      row.rate,
      row.orders,
      plain(row.sales),
      plain(row.refunds),
      plain(row.commission),
      plain(row.pending),
      plain(row.onHold),
      plain(row.ready),
      plain(row.paidOut),
      STRIPE_LABELS[row.stripeStatus],
    ]),
  ]);
}

export function statementCsv(brandName: string, month: string, statement: Statement, orders: FinanceOrder[]): string {
  return [
    csv([
      ['Closette statement', brandName],
      ['Month', month],
      ['Owed at the start', plain(statement.opening)],
      ['Your share of sales', plain(statement.sales)],
      ['Refunds', plain(statement.refunds)],
      ['Paid to you', plain(statement.payouts)],
      ['Owed at the end', plain(statement.closing)],
    ]),
    '',
    financeOrdersCsv(orders),
  ].join('\r\n');
}
