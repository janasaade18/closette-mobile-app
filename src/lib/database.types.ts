import type { ClosetGarment } from '@/features/closet/types';
import type { DailyOutfitPiece } from '@/features/daily/types';

export type UserRole = 'admin' | 'user';

export type UsersRow = {
  id: string;
  email: string | null;
  display_name: string | null;
  age_range: string | null;
  gender: string | null;
  location: string | null;
  preferred_units: string | null;
  height_cm: string | null;
  top_size: string | null;
  bottom_size: string | null;
  accent_color: string | null;
  photo_url: string | null;
  weather_aware: boolean;
  morning_reminder_enabled: boolean;
  morning_reminder_time: string;
  event_reminders_enabled: boolean;
  preferred_styles: string[];
  preferred_colors: string[];
  preferred_clothing: string[];
  common_occasions: string[];
  onboarding_completed_at: string | null;
  role: UserRole;
  disabled_at: string | null;
  must_change_password: boolean;
  created_at: string;
  updated_at: string;
};

export type BrandRow = {
  id: string;
  name: string;
  description: string | null;
  logo_url: string | null;
  cover_url: string | null;
  website: string | null;
  instagram: string | null;
  contact_email: string | null;
  phone: string | null;
  city: string | null;
  country: string | null;
  category: string | null;
  owner_user_id: string;
  created_by: string | null;
  is_active: boolean;
  created_at: string;
};

export type BrandProductRow = {
  id: string;
  brand_id: string;
  name: string;
  description: string | null;
  price: number | string | null;
  category: string | null;
  image_path: string | null;
  image_url: string | null;
  subcategory: string | null;
  primary_color: string | null;
  secondary_colors: string[] | null;
  formality: string | null;
  gender: string | null;
  style_tags: string[] | null;
  sizes?: string[] | null;
  corrected_fields?: string[] | null;
  pattern: string | null;
  fit?: string | null;
  temperature_min_c: number | null;
  temperature_max_c: number | null;
  is_active: boolean;
  is_featured: boolean;
  featured_at: string | null;
  sale_price?: number | string | null;
  sale_starts_at?: string | null;
  sale_ends_at?: string | null;
  hidden_by_admin?: boolean;
  hidden_reason?: string | null;
  hidden_by?: string | null;
  hidden_at?: string | null;
  out_of_stock?: boolean;
  photo_status?: 'pending' | 'approved' | 'rejected' | 'review';
  photo_reasons?: { code: string; message: string }[];
  photo_tips?: { code: string; message: string }[];
  photo_checked_at?: string | null;
  photo_decided_by?: string | null;
  photo_check_requested?: boolean;
  created_at: string;
  updated_at: string;
};

export type ProductOrderStatus =
  | 'pending'
  | 'confirmed'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'returned';

/** before_payments: placed before the app took payments. */
export type PaymentStatus =
  | 'before_payments'
  | 'unpaid'
  | 'expired'
  | 'failed'
  | 'paid'
  | 'refunding'
  | 'refund_failed'
  | 'refunded';

/** Where in the app the product was added to the cart. */
export type OrderSource = 'shop' | 'muse' | 'try_on' | 'featured' | 'brand_page';

export type ProductOrderRow = {
  id: string;
  /** Null once the product, brand or account has been deleted. */
  product_id: string | null;
  brand_id: string | null;
  user_id: string | null;
  /** Saved with the order, so they outlive the product and brand. */
  product_name?: string | null;
  brand_name?: string | null;
  quantity: number;
  unit_price: number | string;
  total_amount: number | string;
  customer_name: string;
  customer_phone: string;
  customer_location: string;
  customer_email: string | null;
  notes: string | null;
  status: ProductOrderStatus;
  is_read_by_admin: boolean;
  created_at: string;
  checkout_id: string | null;
  payment_status: PaymentStatus;
  size: string | null;
  source: OrderSource | null;
  paid_at: string | null;
  delivered_at: string | null;
  problem_status: 'open' | 'resolved' | null;
  problem_note: string | null;
  refund_error: string | null;
};

export type OrderAlertRow = {
  id: string;
  order_id: string;
  brand_id: string | null;
  kind: 'new' | 'cancelled' | 'returned' | 'problem';
  created_at: string;
};

export type PayoutRow = {
  id: string;
  brand_id: string | null;
  brand_name: string;
  order_id: string | null;
  method: 'stripe' | 'bank_transfer' | 'cash' | 'other' | 'deducted';
  amount_cents: number;
  reversed_cents: number;
  status: 'sending' | 'paid' | 'failed' | 'cancelled';
  paid_on: string | null;
  reference: string | null;
  failure_reason: string | null;
  created_at: string;
};

export type StripeStatus = 'not_connected' | 'details_needed' | 'ready';

export type FinanceByBrandRpcRow = {
  brand_id: string;
  brand_name: string;
  commission_rate: number | string;
  stripe_status: StripeStatus;
  payouts_paused: boolean;
  order_count: number;
  sales_cents: number;
  refunds_cents: number;
  commission_cents: number;
  pending_cents: number;
  on_hold_cents: number;
  ready_cents: number;
  paid_out_cents: number;
};

export type FinanceOrderRpcRow = {
  order_id: string;
  brand_id: string | null;
  brand_name: string;
  product_name: string;
  size: string | null;
  quantity: number;
  source: OrderSource | null;
  paid_at: string;
  delivered_at: string | null;
  order_status: ProductOrderStatus;
  payment_status: PaymentStatus;
  problem_status: 'open' | 'resolved' | null;
  total_cents: number;
  commission_rate: number | string;
  commission_cents: number;
  brand_cents: number;
  owed_cents: number;
  money_status: 'pending' | 'on_hold' | 'ready' | 'paid_out' | 'refunded' | 'owes_closette';
};

export type BrandStatementRpcRow = {
  opening_cents: number;
  sales_cents: number;
  refunds_cents: number;
  payouts_cents: number;
  closing_cents: number;
};

export type BrandSalesBySourceRpcRow = {
  source: OrderSource | 'other';
  order_count: number;
  sales_cents: number;
};

export type AdminRevenueByBrandRpcRow = {
  brand_id: string;
  brand_name: string;
  order_count: number;
  units_sold: number;
  total_revenue: number | string;
};

export type BrandRevenueSummaryRpcRow = {
  order_count: number;
  units_sold: number;
  total_revenue: number | string;
};

export type BrandApplicationStatus = 'pending' | 'approved' | 'rejected';

export type BrandApplicationRow = {
  id: string;
  brand_name: string;
  website: string | null;
  contact_name: string;
  contact_email: string;
  product_categories: string[];
  message: string | null;
  status: BrandApplicationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  reject_reason: string | null;
  created_at: string;
};

export type BrandApplicationInsert = {
  brand_name: string;
  website?: string | null;
  contact_name: string;
  contact_email: string;
  product_categories?: string[];
  message?: string | null;
  status?: BrandApplicationStatus;
};

export type AdminAuditLogRow = {
  id: string;
  admin_id: string | null;
  action: string;
  target_type: 'brand' | 'product' | 'user' | 'application' | 'order';
  target_id: string;
  details: Record<string, unknown>;
  created_at: string;
};

export type AdminDashboardSummaryRpcRow = {
  total_users: number;
  active_brands: number;
  live_products: number;
  orders_paid_30d: number;
  try_ons_30d: number;
  pending_applications: number;
  failed_tryons_today: number;
};

export type AdminDashboardDailyRpcRow = {
  day: string;
  signups: number;
  orders_paid: number;
  try_ons: number;
};

export type ProductEventType = 'view' | 'add_to_cart' | 'try_on' | 'muse_suggested';

export type ProductEventSource =
  | 'shop'
  | 'home'
  | 'featured'
  | 'brand_page'
  | 'miroir'
  | 'product_sheet'
  | 'try_on'
  | 'muse'
  | 'daily';

export type ProductEventRow = {
  id: string;
  product_id: string;
  brand_id: string;
  user_id: string | null;
  event_type: ProductEventType;
  source: ProductEventSource | null;
  created_at: string;
};

export type ProductEventInsert = {
  product_id: string;
  event_type: ProductEventType;
  source?: ProductEventSource | null;
  id?: string;
  brand_id?: string;
  user_id?: string | null;
  created_at?: string;
};

export type OutfitDayRow = {
  id: string;
  user_id: string;
  day: string;
  status: 'planned' | 'worn';
  hidden?: boolean;
  pieces: DailyOutfitPiece[];
  was_planned: boolean;
  occasion: string | null;
  note: string | null;
  recommendation_id: string | null;
  outfit_id: string | null;
  created_at: string;
  updated_at: string;
};

export type CalendarEventRow = {
  id: string;
  user_id: string;
  day: string;
  title: string;
  important: boolean;
  created_at: string;
  updated_at: string;
};

export type SavedOutfitRow = {
  id: string;
  user_id: string;
  name: string;
  hidden?: boolean;
  pieces: DailyOutfitPiece[];
  pieces_key: string;
  occasion: string | null;
  source: 'daily' | 'muse' | 'calendar';
  recommendation_id: string | null;
  outfit_id: string | null;
  created_at: string;
};

export type BrandCollectionRow = {
  id: string;
  brand_id: string;
  name: string;
  sort_order: number;
  created_at: string;
};

export type BrandCollectionInsert = {
  brand_id: string;
  name: string;
  sort_order?: number;
  id?: string;
  created_at?: string;
};

export type BrandCollectionProductRow = {
  collection_id: string;
  product_id: string;
  sort_order: number;
};

export type BrandProductStatsRpcRow = {
  product_id: string;
  product_name: string;
  category: string | null;
  is_active: boolean;
  is_featured: boolean;
  image_path: string | null;
  image_url: string | null;
  views: number;
  cart_adds: number;
  orders_placed: number;
  orders_paid: number;
  try_ons: number;
  muse_suggestions: number;
};

export type BrandDailyEventRpcRow = {
  day: string;
  views: number;
  orders_paid: number;
  try_ons: number;
  muse_suggestions: number;
};

export type MuseUserMemoryRow = {
  user_id: string;
  summary: string | null;
  facts: string[] | null;
  updated_at: string;
};

export type MuseChatThreadRow = {
  id: string;
  user_id: string;
  title: string;
  context: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type MuseChatMessageRow = {
  id: string;
  thread_id: string;
  user_id: string;
  role: string;
  content: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
};

export type MuseUserPlaceRow = {
  id: string;
  user_id: string;
  kind: string;
  label: string;
  query_name: string;
  nickname: string | null;
  notes: string | null;
  for_date: string | null;
  latitude: number | null;
  longitude: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type Relationship = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne?: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};

type Table<
  Row,
  Insert = Partial<Row>,
  Update = Partial<Row>,
  Relationships extends Relationship[] = [],
> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: Relationships;
};

export type Database = {
  public: {
    Tables: {
      users: Table<UsersRow>;
      garments: Table<ClosetGarment>;
      brands: Table<BrandRow>;
      brand_products: Table<
        BrandProductRow,
        Partial<BrandProductRow>,
        Partial<BrandProductRow>,
        [
          {
            foreignKeyName: 'brand_products_brand_id_fkey';
            columns: ['brand_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id'];
          },
        ]
      >;
      product_events: Table<ProductEventRow, ProductEventInsert, Partial<ProductEventRow>>;
      outfit_days: Table<OutfitDayRow>;
      calendar_events: Table<CalendarEventRow>;
      saved_outfits: Table<SavedOutfitRow>;
      brand_collections: Table<
        BrandCollectionRow,
        BrandCollectionInsert,
        Partial<BrandCollectionRow>
      >;
      brand_collection_products: Table<
        BrandCollectionProductRow,
        BrandCollectionProductRow,
        Partial<BrandCollectionProductRow>
      >;
      brand_applications: Table<
        BrandApplicationRow,
        BrandApplicationInsert,
        Partial<BrandApplicationRow>
      >;
      admin_audit_log: Table<
        AdminAuditLogRow,
        Partial<AdminAuditLogRow>,
        Partial<AdminAuditLogRow>
      >;
      product_orders: Table<ProductOrderRow>;
      order_alerts: Table<OrderAlertRow>;
      checkouts: Table<{ id: string; status: string; total_cents: number; paid_at: string | null; created_at: string }>;
      payouts: Table<PayoutRow>;
      payment_settings: Table<{ id: boolean; hold_days: number }>;
      muse_user_memory: Table<MuseUserMemoryRow>;
      muse_chat_threads: Table<MuseChatThreadRow>;
      muse_chat_messages: Table<MuseChatMessageRow>;
      muse_user_places: Table<MuseUserPlaceRow>;
    };
    Views: Record<string, never>;
    Functions: {
      trash_garments: {
        Args: { p_ids: string[] };
        Returns: number;
      };
      restore_garments: {
        Args: { p_ids: string[] };
        Returns: number;
      };
      garment_outfit_usage: {
        Args: { p_garment: string };
        Returns: { saved_count: number; planned_count: number; worn_count: number };
      };
      is_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      current_brand_id: {
        Args: Record<string, never>;
        Returns: string;
      };
      brand_product_stats: {
        Args: {
          p_brand_id: string;
          p_from?: string | null;
          p_to?: string | null;
        };
        Returns: BrandProductStatsRpcRow[];
      };
      brand_daily_event_series: {
        Args: {
          p_brand_id: string;
          p_from: string;
          p_to: string;
        };
        Returns: BrandDailyEventRpcRow[];
      };
      admin_dashboard_summary: {
        Args: {
          p_from: string;
          p_to: string;
        };
        Returns: AdminDashboardSummaryRpcRow[];
      };
      admin_dashboard_daily_series: {
        Args: {
          p_from: string;
          p_to: string;
        };
        Returns: AdminDashboardDailyRpcRow[];
      };
      admin_revenue_by_brand: {
        Args: {
          p_brand_id?: string | null;
          p_from?: string | null;
          p_to?: string | null;
        };
        Returns: AdminRevenueByBrandRpcRow[];
      };
      finance_by_brand: {
        Args: { p_brand_id?: string | null; p_from?: string | null; p_to?: string | null };
        Returns: FinanceByBrandRpcRow[];
      };
      finance_orders: {
        Args: { p_brand_id?: string | null; p_from?: string | null; p_to?: string | null };
        Returns: FinanceOrderRpcRow[];
      };
      brand_statement: {
        Args: { p_brand_id: string; p_from: string; p_to: string };
        Returns: BrandStatementRpcRow[];
      };
      brand_sales_by_source: {
        Args: { p_brand_id: string; p_from?: string | null; p_to?: string | null };
        Returns: BrandSalesBySourceRpcRow[];
      };
      admin_record_payout: {
        Args: {
          p_brand_id: string;
          p_amount_cents: number;
          p_paid_on: string;
          p_method: string;
          p_reference: string | null;
        };
        Returns: string;
      };
      admin_set_commission: { Args: { p_brand_id: string; p_rate: number }; Returns: null };
      admin_pause_payouts: { Args: { p_brand_id: string; p_paused: boolean }; Returns: null };
      admin_set_hold_days: { Args: { p_days: number }; Returns: null };
      admin_release_problem: { Args: { p_order_id: string }; Returns: null };
      report_order_problem: { Args: { p_order_id: string; p_note: string }; Returns: null };
      brand_revenue_summary: {
        Args: {
          p_brand_id: string;
          p_from?: string | null;
          p_to?: string | null;
        };
        Returns: BrandRevenueSummaryRpcRow[];
      };
      cancel_my_order: {
        Args: {
          p_order_id: string;
        };
        Returns: ProductOrderRow;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
