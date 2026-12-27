import { Linking, Platform } from 'react-native';

import { invokeFunction } from '@/features/auth/functions';
import { brandImageUrl } from '@/features/catalog/api';
import type { Payment } from '@/features/orders/receipt';
import { sizeLabel } from '@/features/shop/sizeLabel';
import type {
  AdminRevenueByBrandRpcRow,
  BrandRevenueSummaryRpcRow,
  OrderSource,
  PaymentStatus,
  ProductOrderRow,
  ProductOrderStatus,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type OrderWithDetails = {
  id: string;
  productId: string | null;
  productName: string;
  productImageUrl: string | null;
  brandId: string | null;
  brandName: string;
  userId: string | null;
  quantity: number;
  unitPrice: number;
  totalAmount: number;
  customerName: string;
  customerPhone: string;
  customerLocation: string;
  customerEmail: string | null;
  notes: string | null;
  status: ProductOrderStatus;
  isReadByAdmin: boolean;
  createdAt: string;
  checkoutId: string | null;
  paymentStatus: PaymentStatus;
  size: string | null;
  source: OrderSource | null;
  deliveredAt: string | null;
  problemStatus: 'open' | 'resolved' | null;
  problemNote: string | null;
  refundError: string | null;
};

/** Checkouts nobody paid for. Brands can't read them, and nobody lists them. */
const NOT_PAID = '(unpaid,expired,failed)';

export type BrandRevenueRow = {
  brandId: string;
  brandName: string;
  orderCount: number;
  unitsSold: number;
  totalRevenue: number;
};

export type BrandRevenueSummary = {
  orderCount: number;
  unitsSold: number;
  totalRevenue: number;
};

type JoinedOrder = ProductOrderRow & {
  brand_products:
    | { name: string; image_path: string | null; image_url: string | null }
    | { name: string; image_path: string | null; image_url: string | null }[]
    | null;
  brands: { name: string } | { name: string }[] | null;
};

function mapJoinedOrder(row: JoinedOrder): OrderWithDetails {
  const prod = Array.isArray(row.brand_products)
    ? row.brand_products[0]
    : row.brand_products;
  const brand = Array.isArray(row.brands) ? row.brands[0] : row.brands;
  const external = prod?.image_url?.trim() || null;
  return {
    id: row.id,
    productId: row.product_id,
    productName: row.product_name ?? prod?.name ?? 'Product',
    productImageUrl: external
      ? brandImageUrl(external)
      : brandImageUrl(prod?.image_path ?? null),
    brandId: row.brand_id,
    brandName: row.brand_name ?? brand?.name ?? 'Brand',
    userId: row.user_id,
    quantity: Number(row.quantity) || 1,
    unitPrice: Number(row.unit_price) || 0,
    totalAmount: Number(row.total_amount) || 0,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    customerLocation: row.customer_location,
    customerEmail: row.customer_email ?? null,
    notes: row.notes ?? null,
    status: row.status,
    isReadByAdmin: Boolean(row.is_read_by_admin),
    createdAt: row.created_at,
    checkoutId: row.checkout_id ?? null,
    paymentStatus: row.payment_status ?? 'before_payments',
    size: row.size ?? null,
    source: row.source ?? null,
    deliveredAt: row.delivered_at ?? null,
    problemStatus: row.problem_status ?? null,
    problemNote: row.problem_note ?? null,
    refundError: row.refund_error ?? null,
  };
}

const ORDERS_PAGE = 500;

/** Reads every page, so totals and exports cover all the orders and not just the newest. */
async function allOrders(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<OrderWithDetails[]> {
  const rows = new Map<string, JoinedOrder>();
  for (let from = 0; ; from += ORDERS_PAGE) {
    const { data, error } = await page(from, from + ORDERS_PAGE - 1);
    if (error) throw error;
    // An order placed meanwhile shifts the pages, so the same one can come twice.
    for (const row of (data ?? []) as JoinedOrder[]) rows.set(row.id, row);
    if ((data?.length ?? 0) < ORDERS_PAGE) return [...rows.values()].map(mapJoinedOrder);
  }
}

export async function fetchAdminOrders(filters?: {
  brandId?: string | null;
  status?: ProductOrderStatus | 'all';
  from?: string | null;
  to?: string | null;
}): Promise<OrderWithDetails[]> {
  return allOrders((first, last) => {
    let query = supabase
    .from('product_orders')
    .select('*, brand_products(name, image_path, image_url), brands(name)')
    .not('payment_status', 'in', NOT_PAID)
    .order('created_at', { ascending: false })
    .order('id')
    .range(first, last);

  if (filters?.brandId) query = query.eq('brand_id', filters.brandId);
  if (filters?.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }
  if (filters?.from) query = query.gte('created_at', filters.from);
  if (filters?.to) query = query.lte('created_at', filters.to);

    return query;
  });
}

export async function fetchMyOrders(): Promise<OrderWithDetails[]> {
  const { data, error } = await supabase
    .from('product_orders')
    .select('*, brand_products(name, image_path, image_url), brands(name)')
    .not('payment_status', 'in', NOT_PAID)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return ((data ?? []) as unknown as JoinedOrder[]).map(mapJoinedOrder);
}

export async function fetchOrder(orderId: string): Promise<OrderWithDetails | null> {
  const { data, error } = await supabase
    .from('product_orders')
    .select('*, brand_products(name, image_path, image_url), brands(name)')
    .eq('id', orderId)
    .maybeSingle();
  if (error) throw error;
  return data ? mapJoinedOrder(data as unknown as JoinedOrder) : null;
}

/** Orders an admin has to decide about: a reported problem, or a refund that failed. */
export async function fetchOrderProblems(): Promise<OrderWithDetails[]> {
  const { data, error } = await supabase
    .from('product_orders')
    .select('*, brand_products(name, image_path, image_url), brands(name)')
    .or('problem_status.eq.open,payment_status.eq.refund_failed')
    .order('created_at', { ascending: true })
    .limit(100);
  if (error) throw error;
  return ((data ?? []) as unknown as JoinedOrder[]).map(mapJoinedOrder);
}

export async function fetchUnreadAdminOrderCount(): Promise<number> {
  const { count, error } = await supabase
    .from('product_orders')
    .select('id', { count: 'exact', head: true })
    .not('payment_status', 'in', NOT_PAID)
    .eq('is_read_by_admin', false);
  if (error) throw error;
  return count ?? 0;
}

export async function markOrderReadByAdmin(orderId: string): Promise<void> {
  const { error } = await supabase
    .from('product_orders')
    .update({ is_read_by_admin: true })
    .eq('id', orderId);
  if (error) throw error;
}

export async function markAllOrdersReadByAdmin(): Promise<void> {
  const { error } = await supabase
    .from('product_orders')
    .update({ is_read_by_admin: true })
    .eq('is_read_by_admin', false);
  if (error) throw error;
}

export async function updateOrderStatus(
  orderId: string,
  status: ProductOrderStatus,
): Promise<void> {
  const { error } = await supabase
    .from('product_orders')
    .update({ status, is_read_by_admin: true })
    .eq('id', orderId);
  if (error?.message.includes('order_already_paid_out')) {
    throw new Error('The brand has been paid for this order, so it stays delivered. Use Return and refund instead.');
  }
  if (error?.message.includes('order_status_not_allowed')) {
    throw new Error('This order has already moved on. Refresh to see its current status.');
  }
  if (error) throw error;
}

export async function fetchBrandOrders(
  brandId: string,
  filters?: {
    productId?: string | null;
    status?: ProductOrderStatus | 'all';
    from?: string | null;
    to?: string | null;
  },
): Promise<OrderWithDetails[]> {
  return allOrders((first, last) => {
    let query = supabase
    .from('product_orders')
    .select('*, brand_products(name, image_path, image_url), brands(name)')
    .not('payment_status', 'in', NOT_PAID)
    .eq('brand_id', brandId)
    .order('created_at', { ascending: false })
    .order('id')
    .range(first, last);

  if (filters?.productId) query = query.eq('product_id', filters.productId);
  if (filters?.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }
  if (filters?.from) query = query.gte('created_at', filters.from);
  if (filters?.to) query = query.lte('created_at', filters.to);

    return query;
  });
}

/** Orders the brand still has to send. */
export async function fetchPendingBrandOrderCount(brandId: string): Promise<number> {
  const { count, error } = await supabase
    .from('product_orders')
    .select('id', { count: 'exact', head: true })
    .eq('brand_id', brandId)
    .in('status', ['pending', 'confirmed'])
    .in('payment_status', ['before_payments', 'paid']);
  if (error) throw error;
  return count ?? 0;
}

const ORDER_STEPS: ProductOrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered'];

type Movable = Pick<OrderWithDetails, 'status' | 'paymentStatus'>;

const isOver = (status: ProductOrderStatus) => status === 'cancelled' || status === 'returned';

/** Paid orders are cancelled or returned with a refund, not by changing the status. */
export function refundAction(order: Movable, by: 'shopper' | 'brand' | 'admin'): 'cancel' | 'return' | null {
  if (by === 'admin' && order.paymentStatus === 'refund_failed') {
    return order.status === 'returned' ? 'return' : 'cancel';
  }
  if (order.paymentStatus !== 'paid') return null;
  if (order.status === 'pending' || order.status === 'confirmed') return 'cancel';
  if (by !== 'admin') return null;
  if (order.status === 'shipped') return 'cancel';
  return order.status === 'delivered' ? 'return' : null;
}

/** Brands move an order forward, or cancel an unpaid one before it ships. The database checks this too. */
export function brandCanMoveOrder(order: Movable, to: ProductOrderStatus): boolean {
  const from = order.status;
  if (from === to || isOver(from) || to === 'returned') return false;
  if (to === 'cancelled') {
    return order.paymentStatus === 'before_payments' && (from === 'pending' || from === 'confirmed');
  }
  if (order.paymentStatus !== 'before_payments' && order.paymentStatus !== 'paid') return false;
  return ORDER_STEPS.indexOf(to) > ORDER_STEPS.indexOf(from);
}

/** Admins can also move an order back to correct a mistake. */
export function adminCanMoveOrder(order: Movable, to: ProductOrderStatus): boolean {
  if (order.status === to) return false;
  if (order.paymentStatus === 'before_payments') return true;
  return order.paymentStatus === 'paid' && to !== 'pending' && !isOver(to);
}

export async function updateBrandOrderStatus(
  orderId: string,
  status: ProductOrderStatus,
): Promise<void> {
  const { error } = await supabase
    .from('product_orders')
    .update({ status })
    .eq('id', orderId);
  if (error?.message.includes('order_status_not_allowed')) {
    throw new Error('This order has already moved on. Refresh to see its current status.');
  }
  if (error) throw error;
}

export type RefundResult = {
  status: ProductOrderStatus;
  refund: 'done' | 'on_its_way' | 'failed';
};

/** Cancels or returns a paid order and refunds the customer. */
export function refundOrder(orderId: string): Promise<RefundResult> {
  return invokeFunction<RefundResult>('refund-order', { orderId });
}

export function refundMessage(result: RefundResult): string {
  const what = result.status === 'returned' ? 'returned' : 'cancelled';
  if (result.refund === 'done') return `The order is ${what} and refunded.`;
  if (result.refund === 'on_its_way') return `The order is ${what}. The refund is on its way.`;
  return `The order is ${what}, but the refund didn’t go through. Closette will look into it.`;
}

/** Cancels an order from before the app took payments. */
export async function cancelMyOrder(orderId: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_my_order', {
    p_order_id: orderId,
  });
  if (error) {
    if (error.message.includes('order_cannot_be_cancelled')) {
      throw new Error('This order can no longer be cancelled.');
    }
    throw error;
  }
}

/** The database allows the same: a paid order that has shipped, so also one that never arrived. */
export function canReportProblem(
  order: Pick<OrderWithDetails, 'status' | 'paymentStatus' | 'problemStatus'>,
): boolean {
  return (
    (order.status === 'shipped' || order.status === 'delivered') &&
    order.paymentStatus === 'paid' &&
    order.problemStatus !== 'open'
  );
}

export async function reportOrderProblem(orderId: string, note: string): Promise<void> {
  if (note.trim().length < 3) throw new Error('Tell us what’s wrong with your order.');
  const { error } = await supabase.rpc('report_order_problem', { p_order_id: orderId, p_note: note.trim() });
  if (error?.message.includes('problem_not_allowed')) {
    throw new Error('You can report a problem once your order has shipped.');
  }
  if (error) throw error;
}

/** This person's payments, for their receipts. */
export async function fetchMyPayments(): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('checkouts')
    .select('id, paid_at, total_cents')
    .eq('status', 'paid')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []).flatMap((row) =>
    row.paid_at ? [{ id: row.id, paidAt: row.paid_at, totalCents: Number(row.total_cents) }] : [],
  );
}

/** "Linen shirt · Size M" */
export function orderName(order: Pick<OrderWithDetails, 'productName' | 'size'>): string {
  return order.size ? `${order.productName} · Size ${sizeLabel(order.size)}` : order.productName;
}

export function sanitizeWhatsAppPhone(rawPhone: string): string | null {
  const trimmed = rawPhone.trim();
  const withoutLeading00 = trimmed.startsWith('00') ? trimmed.slice(2) : trimmed;
  const digits = withoutLeading00.replace(/\D/g, '');
  return digits.length >= 6 ? digits : null;
}

export function buildWhatsAppOrderUrl(order: OrderWithDetails): string | null {
  const digits = sanitizeWhatsAppPhone(order.customerPhone);
  if (!digits) return null;
  const lines = [
    `Hi ${order.customerName},`,
    `Regarding your Closette order for ${order.quantity} × ${orderName(order)} (${order.brandName}) — Total: ${formatCurrency(order.totalAmount)}.`,
    `Delivery location: ${order.customerLocation}.`,
    `Current status: ${order.status}.`,
  ];
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export async function openWhatsAppChat(order: OrderWithDetails): Promise<boolean> {
  const url = buildWhatsAppOrderUrl(order);
  if (!url) return false;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  }
  const canOpen = await Linking.canOpenURL(url);
  if (!canOpen) return false;
  await Linking.openURL(url);
  return true;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildOrdersCsv(orders: OrderWithDetails[]): string {
  const header = [
    'Order ID',
    'Date',
    'Status',
    'Payment',
    'Brand',
    'Product',
    'Size',
    'Quantity',
    'Unit Price',
    'Total Amount',
    'Customer Name',
    'Customer Phone',
    'Customer Location',
    'Customer Email',
    'Notes',
  ];
  const lines = [
    header.map(escapeCsvCell).join(','),
    ...orders.map((order) =>
      [
        order.id,
        order.createdAt,
        order.status,
        order.paymentStatus,
        order.brandName,
        order.productName,
        order.size ? sizeLabel(order.size) : '',
        order.quantity,
        order.unitPrice.toFixed(2),
        order.totalAmount.toFixed(2),
        order.customerName,
        order.customerPhone,
        order.customerLocation,
        order.customerEmail ?? '',
        order.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    ),
  ];
  return lines.join('\r\n');
}

export async function fetchAdminRevenueByBrand(filters?: {
  brandId?: string | null;
  from?: string | null;
  to?: string | null;
}): Promise<BrandRevenueRow[]> {
  const { data, error } = await supabase.rpc('admin_revenue_by_brand', {
    p_brand_id: filters?.brandId ?? null,
    p_from: filters?.from ?? null,
    p_to: filters?.to ?? null,
  });
  if (error) throw error;
  return ((data ?? []) as AdminRevenueByBrandRpcRow[]).map((row) => ({
    brandId: row.brand_id,
    brandName: row.brand_name,
    orderCount: Number(row.order_count) || 0,
    unitsSold: Number(row.units_sold) || 0,
    totalRevenue: Number(row.total_revenue) || 0,
  }));
}

export async function fetchBrandRevenueSummary(
  brandId: string,
  filters?: { from?: string | null; to?: string | null },
): Promise<BrandRevenueSummary> {
  const { data, error } = await supabase.rpc('brand_revenue_summary', {
    p_brand_id: brandId,
    p_from: filters?.from ?? null,
    p_to: filters?.to ?? null,
  });
  if (error) throw error;
  const row = ((data ?? []) as BrandRevenueSummaryRpcRow[])[0];
  return {
    orderCount: Number(row?.order_count) || 0,
    unitsSold: Number(row?.units_sold) || 0,
    totalRevenue: Number(row?.total_revenue) || 0,
  };
}

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  before_payments: 'Not paid in the app',
  unpaid: 'Not paid',
  expired: 'Not paid',
  failed: 'Not paid',
  paid: 'Paid',
  refunding: 'Refund on its way',
  refund_failed: 'Refund failed',
  refunded: 'Refunded',
};

/** Orders that count as revenue: paid and not refunded. */
export const countsAsRevenue = (order: Pick<OrderWithDetails, 'paymentStatus'>) => order.paymentStatus === 'paid';

export function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
