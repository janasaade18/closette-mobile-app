import { Linking, Platform } from 'react-native';

import { brandImageUrl } from '@/features/catalog/api';
import type {
  AdminRevenueByBrandRpcRow,
  BrandRevenueSummaryRpcRow,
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
};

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
  };
}

export async function placeProductOrder(input: {
  productId: string;
  quantity: number;
  customerName: string;
  customerPhone: string;
  customerLocation: string;
  customerEmail?: string | null;
  notes?: string | null;
}): Promise<ProductOrderRow> {
  const name = input.customerName.trim();
  const phone = input.customerPhone.trim();
  const location = input.customerLocation.trim();
  if (!name) throw new Error('Enter your full name.');
  if (phone.length < 3) throw new Error('Enter a valid phone number.');
  if (location.length < 2) throw new Error('Enter your delivery location.');

  const { data, error } = await supabase
    .from('product_orders')
    .insert({
      product_id: input.productId,
      quantity: Math.max(1, Math.min(99, Math.floor(input.quantity) || 1)),
      unit_price: 0,
      total_amount: 0,
      customer_name: name,
      customer_phone: phone,
      customer_location: location,
      customer_email: input.customerEmail?.trim() || null,
      notes: input.notes?.trim() || null,
    })
    .select('*')
    .single();

  if (error) {
    if (error.message.includes('product_out_of_stock')) {
      throw new Error('Sorry, this product is currently out of stock.');
    }
    if (error.message.includes('product_unavailable')) {
      throw new Error('This product is no longer available.');
    }
    throw error;
  }
  return data as ProductOrderRow;
}

export async function fetchAdminOrders(filters?: {
  brandId?: string | null;
  status?: ProductOrderStatus | 'all';
  from?: string | null;
  to?: string | null;
}): Promise<OrderWithDetails[]> {
  let query = supabase
    .from('product_orders')
    .select('*, brand_products(name, image_path, image_url), brands(name)')
    .order('created_at', { ascending: false })
    .limit(200);

  if (filters?.brandId) query = query.eq('brand_id', filters.brandId);
  if (filters?.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }
  if (filters?.from) query = query.gte('created_at', filters.from);
  if (filters?.to) query = query.lte('created_at', filters.to);

  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as unknown as JoinedOrder[]).map(mapJoinedOrder);
}

export async function fetchMyOrders(): Promise<OrderWithDetails[]> {
  const { data, error } = await supabase
    .from('product_orders')
    .select('*, brand_products(name, image_path, image_url), brands(name)')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return ((data ?? []) as unknown as JoinedOrder[]).map(mapJoinedOrder);
}

export async function fetchUnreadAdminOrderCount(): Promise<number> {
  const { count, error } = await supabase
    .from('product_orders')
    .select('id', { count: 'exact', head: true })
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
  let query = supabase
    .from('product_orders')
    .select('*, brand_products(name, image_path, image_url), brands(name)')
    .eq('brand_id', brandId)
    .order('created_at', { ascending: false })
    .limit(200);

  if (filters?.productId) query = query.eq('product_id', filters.productId);
  if (filters?.status && filters.status !== 'all') {
    query = query.eq('status', filters.status);
  }
  if (filters?.from) query = query.gte('created_at', filters.from);
  if (filters?.to) query = query.lte('created_at', filters.to);

  const { data, error } = await query;
  if (error) throw error;
  return ((data ?? []) as unknown as JoinedOrder[]).map(mapJoinedOrder);
}

export async function fetchPendingBrandOrderCount(brandId: string): Promise<number> {
  const { count, error } = await supabase
    .from('product_orders')
    .select('id', { count: 'exact', head: true })
    .eq('brand_id', brandId)
    .eq('status', 'pending');
  if (error) throw error;
  return count ?? 0;
}

const ORDER_STEPS: ProductOrderStatus[] = ['pending', 'confirmed', 'shipped', 'delivered'];

/** Brands move an order forward, or cancel it before it ships. The database checks this too. */
export function brandCanMoveOrder(from: ProductOrderStatus, to: ProductOrderStatus): boolean {
  if (from === to || from === 'cancelled') return false;
  if (to === 'cancelled') return from === 'pending' || from === 'confirmed';
  return ORDER_STEPS.indexOf(to) > ORDER_STEPS.indexOf(from);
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
    `Regarding your Closette order for ${order.quantity} × ${order.productName} (${order.brandName}) — Total: ${formatCurrency(order.totalAmount)}.`,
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
    'Brand',
    'Product',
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
        order.brandName,
        order.productName,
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

export function formatCurrency(amount: number): string {
  return `$${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
