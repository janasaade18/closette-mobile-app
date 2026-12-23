import { Platform } from 'react-native';

import { brandImageUrl } from '@/features/catalog/api';
import type {
  BrandDailyEventRpcRow,
  BrandProductStatsRpcRow,
  BrandSalesBySourceRpcRow,
} from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type AnalyticsRange = '7d' | '30d' | 'all';

export type ProductStatRow = {
  productId: string;
  productName: string;
  category: string | null;
  isActive: boolean;
  isFeatured: boolean;
  imageUrl: string | null;
  views: number;
  cartAdds: number;
  ordersPlaced: number;
  ordersPaid: number;
  tryOns: number;
  museSuggestions: number;
  /** Paid orders for each view. */
  conversion: number;
};

export type DailyEventPoint = {
  day: string;
  label: string;
  views: number;
  ordersPaid: number;
  tryOns: number;
  museSuggestions: number;
};

export type BrandAnalyticsSummary = {
  productsLive: number;
  views: number;
  cartAdds: number;
  ordersPlaced: number;
  ordersPaid: number;
  tryOns: number;
  museSuggestions: number;
  conversion: number;
  hasActivity: boolean;
};

/**
 * Shared date window used by both Dashboard (30d) and Analytics (7d / 30d / all)
 * so totals always match for the same 30-day period.
 */
export function analyticsDateWindow(
  range: AnalyticsRange,
  now: Date = new Date(),
): { from: string | null; to: string } {
  const end = new Date(now);
  // End of current UTC day so today's events are always included consistently.
  end.setUTCHours(23, 59, 59, 999);
  if (range === 'all') {
    return { from: null, to: end.toISOString() };
  }
  const days = range === '7d' ? 7 : 30;
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  start.setUTCHours(0, 0, 0, 0);
  return { from: start.toISOString(), to: end.toISOString() };
}

export function conversionRate(ordersPaid: number, views: number): number {
  if (views <= 0) return 0;
  return ordersPaid / views;
}

export function formatConversion(ordersPaid: number, views: number): string {
  return `${(conversionRate(ordersPaid, views) * 100).toFixed(1)}%`;
}

function mapStatRow(row: BrandProductStatsRpcRow): ProductStatRow {
  const views = Number(row.views) || 0;
  const ordersPaid = Number(row.orders_paid) || 0;
  const tryOns = Number(row.try_ons) || 0;
  const museSuggestions = Number(row.muse_suggestions) || 0;
  const external = row.image_url?.trim() || null;
  return {
    productId: row.product_id,
    productName: row.product_name,
    category: row.category ?? null,
    isActive: Boolean(row.is_active),
    isFeatured: Boolean(row.is_featured),
    imageUrl: external ? brandImageUrl(external) : brandImageUrl(row.image_path),
    views,
    cartAdds: Number(row.cart_adds) || 0,
    ordersPlaced: Number(row.orders_placed) || 0,
    ordersPaid,
    tryOns,
    museSuggestions,
    conversion: conversionRate(ordersPaid, views),
  };
}

function formatDayLabel(isoDay: string): string {
  const parts = isoDay.split('-');
  if (parts.length !== 3) return isoDay;
  const months = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const monthIdx = Number(parts[1]) - 1;
  const dayNum = Number(parts[2]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(dayNum)) return isoDay;
  return `${months[monthIdx]} ${dayNum}`;
}

function mapDailyRow(row: BrandDailyEventRpcRow): DailyEventPoint {
  return {
    day: row.day,
    label: formatDayLabel(row.day),
    views: Number(row.views) || 0,
    ordersPaid: Number(row.orders_paid) || 0,
    tryOns: Number(row.try_ons) || 0,
    museSuggestions: Number(row.muse_suggestions) || 0,
  };
}

export async function fetchBrandProductStats(
  brandId: string,
  range: AnalyticsRange,
  windowOverride?: { from: string | null; to: string },
): Promise<ProductStatRow[]> {
  const win = windowOverride ?? analyticsDateWindow(range);
  const { data, error } = await supabase.rpc('brand_product_stats', {
    p_brand_id: brandId,
    p_from: win.from,
    p_to: win.to,
  });
  if (error) throw error;
  return ((data ?? []) as BrandProductStatsRpcRow[]).map(mapStatRow);
}

export async function fetchBrandDailySeries(
  brandId: string,
  from: string,
  to: string,
): Promise<DailyEventPoint[]> {
  const { data, error } = await supabase.rpc('brand_daily_event_series', {
    p_brand_id: brandId,
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  return ((data ?? []) as BrandDailyEventRpcRow[]).map(mapDailyRow);
}

export const SOURCE_LABELS: Record<BrandSalesBySourceRpcRow['source'], string> = {
  shop: 'Shop',
  muse: 'Muse',
  try_on: 'See it on me',
  featured: 'Featured',
  brand_page: 'Brand page',
  other: 'Other',
};

export type SourceSales = { source: string; orders: number; sales: number };

/** Where in the app paid orders came from. */
export async function fetchSalesBySource(
  brandId: string,
  win: { from: string | null; to: string },
): Promise<SourceSales[]> {
  const { data, error } = await supabase.rpc('brand_sales_by_source', {
    p_brand_id: brandId,
    p_from: win.from,
    p_to: win.to,
  });
  if (error) throw error;
  return ((data ?? []) as BrandSalesBySourceRpcRow[]).map((row) => ({
    source: SOURCE_LABELS[row.source] ?? 'Other',
    orders: Number(row.order_count) || 0,
    sales: (Number(row.sales_cents) || 0) / 100,
  }));
}

export function summarizeProductStats(rows: ProductStatRow[]): BrandAnalyticsSummary {
  let productsLive = 0;
  let views = 0;
  let cartAdds = 0;
  let ordersPlaced = 0;
  let ordersPaid = 0;
  let tryOns = 0;
  let museSuggestions = 0;
  for (const row of rows) {
    if (row.isActive) productsLive += 1;
    views += row.views;
    cartAdds += row.cartAdds;
    ordersPlaced += row.ordersPlaced;
    ordersPaid += row.ordersPaid;
    tryOns += row.tryOns;
    museSuggestions += row.museSuggestions;
  }
  const hasActivity = views + cartAdds + ordersPaid + tryOns + museSuggestions > 0;
  return {
    productsLive,
    views,
    cartAdds,
    ordersPlaced,
    ordersPaid,
    tryOns,
    museSuggestions,
    conversion: conversionRate(ordersPaid, views),
    hasActivity,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const text = value == null ? '' : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildAnalyticsCsv(rows: ProductStatRow[]): string {
  const header = [
    'Product',
    'Category',
    'Status',
    'Views',
    'Added to cart',
    'Orders placed',
    'Paid',
    'Views that became paid orders',
    'Try-ons',
    'Muse suggestions',
  ];
  const lines = [header.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.productName,
        row.category ?? '',
        row.isActive ? 'Live' : 'Hidden',
        row.views,
        row.cartAdds,
        row.ordersPlaced,
        row.ordersPaid,
        formatConversion(row.ordersPaid, row.views),
        row.tryOns,
        row.museSuggestions,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\r\n');
}

export function downloadCsvWeb(filename: string, csvContent: string): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
