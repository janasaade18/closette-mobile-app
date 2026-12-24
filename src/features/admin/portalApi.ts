import { createBrandAccount } from '@/features/admin/api';
import type {
  AdminAuditLogRow,
  AdminDashboardDailyRpcRow,
  AdminDashboardSummaryRpcRow,
  BrandApplicationRow,
  BrandApplicationStatus,
} from '@/lib/database.types';
import { nestDevBaseUrl } from '@/lib/devHost';
import { supabase } from '@/lib/supabase';

export type BrandApplication = BrandApplicationRow;

export type AdminDashboardSummary = {
  totalUsers: number;
  activeBrands: number;
  liveProducts: number;
  ordersPaid30d: number;
  tryOns30d: number;
  pendingApplications: number;
  failedTryonsToday: number;
};

export type AdminDashboardDailyPoint = {
  day: string;
  label: string;
  signups: number;
  ordersPaid: number;
  tryOns: number;
};

export type AdminTryOnWorkerRole = 'main' | 'backup';

export type AdminTryOnWorkerHealth = {
  configured: boolean;
  online: boolean;
  engine: string | null;
  modelLoaded: boolean | null;
  version: string | null;
};

export type AdminTryOnLookItem = {
  id: string;
  status: 'queued' | 'running' | 'succeeded' | 'failed';
  createdAt: string;
  finishedAt: string | null;
  worker: AdminTryOnWorkerRole | null;
  engine: string | null;
  totalSteps: number;
  error: string | null;
};

export type AdminTryOnStatus = {
  server: AdminTryOnWorkerHealth;
  workers: {
    main: AdminTryOnWorkerHealth;
    backup: AdminTryOnWorkerHealth;
  };
  today: {
    queued: number;
    running: number;
    succeeded: number;
    failed: number;
  };
  avgSecondsPerPiece: number | null;
  recentLooks: AdminTryOnLookItem[];
  recentFailures: {
    id: string;
    createdAt: string;
    finishedAt: string | null;
    error: string | null;
    worker: AdminTryOnWorkerRole | null;
    engine: string | null;
    totalSteps: number;
  }[];
  checkedAt: string;
};

export type AdminIdentity = {
  id: string;
  email: string | null;
  display_name: string | null;
};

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

export function generateTempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  let out = '';
  for (let i = 0; i < 12; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function submitBrandApplication(input: {
  brandName: string;
  website?: string;
  contactName: string;
  contactEmail: string;
  productCategories: string[];
  message?: string;
  honeypot?: string;
}): Promise<void> {
  // Basic spam protection: if a bot fills the hidden field, silently succeed without inserting.
  if (input.honeypot && input.honeypot.trim().length > 0) {
    return;
  }

  const brandName = input.brandName.trim();
  const contactName = input.contactName.trim();
  const contactEmail = input.contactEmail.trim().toLowerCase();
  if (!brandName) throw new Error('Enter your brand name.');
  if (!contactName) throw new Error('Enter a contact name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    throw new Error('Enter a valid contact email.');
  }

  const { error } = await supabase.from('brand_applications').insert({
    brand_name: brandName,
    website: input.website?.trim() || null,
    contact_name: contactName,
    contact_email: contactEmail,
    product_categories: input.productCategories,
    message: input.message?.trim() || null,
  });

  if (error) {
    if (error.code === '23505' || /one_pending_email|duplicate key/i.test(error.message)) {
      throw new Error('There is already a pending application for this email address.');
    }
    throw error;
  }
}

export async function fetchBrandApplications(
  status?: BrandApplicationStatus | 'all',
): Promise<BrandApplication[]> {
  let query = supabase
    .from('brand_applications')
    .select('*')
    .order('created_at', { ascending: false });

  if (status && status !== 'all') {
    query = query.eq('status', status);
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as BrandApplication[];
}

export async function fetchBrandApplication(
  applicationId: string,
): Promise<BrandApplication | null> {
  const { data, error } = await supabase
    .from('brand_applications')
    .select('*')
    .eq('id', applicationId)
    .maybeSingle();
  if (error) throw error;
  return (data as BrandApplication | null) ?? null;
}

export async function approveBrandApplication(
  application: BrandApplication,
  customTempPassword?: string,
) {
  const tempPassword = (customTempPassword?.trim() || generateTempPassword());
  const created = await createBrandAccount({
    name: application.brand_name,
    description: application.message?.trim() ?? '',
    email: application.contact_email,
    password: tempPassword,
  });

  if (application.website) {
    await supabase
      .from('brands')
      .update({
        website: application.website,
        contact_email: application.contact_email,
      })
      .eq('id', created.brand.id);
  }

  const { data: updated, error } = await supabase
    .from('brand_applications')
    .update({ status: 'approved', reject_reason: null })
    .eq('id', application.id)
    .select('*')
    .single();
  if (error) throw error;

  return {
    application: updated as BrandApplication,
    brand: created.brand,
    ownerEmail: created.ownerEmail,
    tempPassword,
  };
}

export async function rejectBrandApplication(
  applicationId: string,
  reason: string,
): Promise<BrandApplication> {
  const trimmed = reason.trim();
  if (!trimmed) throw new Error('Enter a reason for rejecting this application.');
  const { data, error } = await supabase
    .from('brand_applications')
    .update({ status: 'rejected', reject_reason: trimmed })
    .eq('id', applicationId)
    .select('*')
    .single();
  if (error) throw error;
  return data as BrandApplication;
}

export async function fetchAdminDashboardSummary(
  from: string,
  to: string,
): Promise<AdminDashboardSummary> {
  const { data, error } = await supabase.rpc('admin_dashboard_summary', {
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  const row = ((data ?? []) as AdminDashboardSummaryRpcRow[])[0];
  return {
    totalUsers: Number(row?.total_users) || 0,
    activeBrands: Number(row?.active_brands) || 0,
    liveProducts: Number(row?.live_products) || 0,
    ordersPaid30d: Number(row?.orders_paid_30d) || 0,
    tryOns30d: Number(row?.try_ons_30d) || 0,
    pendingApplications: Number(row?.pending_applications) || 0,
    failedTryonsToday: Number(row?.failed_tryons_today) || 0,
  };
}

export async function fetchAdminDashboardDailySeries(
  from: string,
  to: string,
): Promise<AdminDashboardDailyPoint[]> {
  const { data, error } = await supabase.rpc('admin_dashboard_daily_series', {
    p_from: from,
    p_to: to,
  });
  if (error) throw error;
  return ((data ?? []) as AdminDashboardDailyRpcRow[]).map((row) => ({
    day: row.day,
    label: formatDayLabel(row.day),
    signups: Number(row.signups) || 0,
    ordersPaid: Number(row.orders_paid) || 0,
    tryOns: Number(row.try_ons) || 0,
  }));
}

type NestEnvelope<T> = {
  success?: boolean;
  data?: T;
  message?: string;
};

export async function fetchAdminTryOnStatus(): Promise<AdminTryOnStatus> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Sign in as an admin first.');

  const url = `${nestDevBaseUrl()}/admin/tryon/status`;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new Error(`Can't reach the Closette server at ${nestDevBaseUrl()}.`);
  }

  const body = (await response.json().catch(() => null)) as
    | NestEnvelope<AdminTryOnStatus>
    | AdminTryOnStatus
    | null;

  if (!response.ok) {
    const msg =
      body && 'message' in body && typeof body.message === 'string'
        ? body.message
        : `Server answered ${response.status}.`;
    throw new Error(msg);
  }

  if (body && 'data' in body && body.data) {
    return body.data;
  }
  return body as AdminTryOnStatus;
}

export async function fetchAdminUsers(): Promise<AdminIdentity[]> {
  const { data, error } = await supabase
    .from('users')
    .select('id, email, display_name')
    .eq('role', 'admin')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data ?? []) as AdminIdentity[];
}

export async function fetchAdminAuditLog(filters?: {
  adminId?: string | null;
  action?: string | null;
  from?: string | null;
  to?: string | null;
}): Promise<AdminAuditLogRow[]> {
  let query = supabase
    .from('admin_audit_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);

  if (filters?.adminId) query = query.eq('admin_id', filters.adminId);
  if (filters?.action) query = query.eq('action', filters.action);
  if (filters?.from) query = query.gte('created_at', filters.from);
  if (filters?.to) query = query.lte('created_at', filters.to);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as AdminAuditLogRow[];
}
