import type { ClosetGarment } from '@/features/closet/types';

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
  pattern: string | null;
  temperature_min_c: number | null;
  temperature_max_c: number | null;
  jewelry_kind: string | null;
  necklace_length_mm: number | null;
  necklace_width_mm: number | null;
  pendant_diameter_mm: number | null;
  measure_image_path: string | null;
  try_on_asset_url: string | null;
  try_on_enabled: boolean | null;
  measure_confidence: number | null;
  measure_status: string | null;
  measure_model_version: string | null;
  is_active: boolean;
  is_featured: boolean;
  featured_at: string | null;
  affiliate_url: string | null;
  created_at: string;
  updated_at: string;
};

export type ProductEventType = 'view' | 'buy_click' | 'try_on' | 'muse_suggested';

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
  buy_clicks: number;
  try_ons: number;
  muse_suggestions: number;
};

export type BrandDailyEventRpcRow = {
  day: string;
  views: number;
  buy_clicks: number;
  try_ons: number;
  muse_suggestions: number;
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
    };
    Views: Record<string, never>;
    Functions: {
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
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
