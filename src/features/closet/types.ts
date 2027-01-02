import type { GarmentFit } from './fit';
import type { StoredColor } from './utils/colorFamilies';

export type ClosetGarment = {
  id: string;
  profile_id: string;
  category: string | null;
  subcategory: string | null;
  confidence: number | null;
  color: {
    /** `name` is the shade ("lime"), `family` the group it belongs to ("green"). */
    primary?: StoredColor;
    secondary?: StoredColor[];
    is_multicolor?: boolean;
  } | null;
  pattern: { primary?: string; confidence?: number } | null;
  texture: { primary?: string; confidence?: number } | null;
  /** Null on shoes and accessories, and on pieces saved before Closette asked. */
  fit?: GarmentFit | null;
  bbox: number[] | null;
  cutout_path: string;
  cutout_url: string | null;
  lighting: unknown;
  model_version: string | null;
  type_model_version: string | null;
  created_at: string;
  /** Set by the database when the item is moved to Trash. */
  trashed_at?: string | null;
};
