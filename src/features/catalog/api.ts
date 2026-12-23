import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';

import { COMPATIBLE_PHOTO, unreadablePhotoMessage } from '@/lib/photoPicker';
import { supabase } from '@/lib/supabase';
import { notify } from '@/features/portal/dialog';
import type { BrandProductRow, BrandRow } from '@/lib/database.types';
import type { MuseGarment } from '@/features/muse/services/museApi';

import type {
  CatalogBrand,
  CatalogProduct,
  JewelryKind,
  MeasureStatus,
} from './types';
import type { PhotoNote } from './photoCheck';
import { computeTryOnEnabled, isJewelryCategory } from './types';

export const BRAND_IMAGE_BUCKET = 'brand-product-images';

const productsById = new Map<string, CatalogProduct>();

export function catalogProductById(id: string) {
  return productsById.get(id);
}

export function rememberProducts(products: CatalogProduct[]) {
  for (const product of products) {
    productsById.set(product.id, product);
  }
}

export function brandImageUrl(path: string | null, version?: string | null) {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  const base = supabase.storage.from(BRAND_IMAGE_BUCKET).getPublicUrl(path).data.publicUrl;
  if (!version) return base;
  return `${base}?v=${encodeURIComponent(version)}`;
}

export function mapBrand(row: BrandRow): CatalogBrand {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    logoUrl: brandImageUrl(row.logo_url, row.logo_url),
    coverUrl: brandImageUrl(row.cover_url, row.cover_url),
    website: row.website,
    instagram: row.instagram,
    contactEmail: row.contact_email,
    phone: row.phone,
    city: row.city,
    country: row.country,
    category: row.category,
    ownerUserId: row.owner_user_id,
    isActive: row.is_active,
    createdAt: row.created_at,
  };
}

function money(value: number | string | null) {
  if (value == null || value === '') return null;
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? amount : null;
}

function asMeasureStatus(value: string | null | undefined): MeasureStatus | null {
  if (
    value === 'pending' ||
    value === 'detected' ||
    value === 'confirmed' ||
    value === 'manual' ||
    value === 'failed'
  ) {
    return value;
  }
  return null;
}

function asJewelryKind(value: string | null | undefined): JewelryKind | null {
  return value === 'necklace' ? 'necklace' : null;
}

export function mapProduct(row: BrandProductRow, brandName: string): CatalogProduct {
  const external = row.image_url?.trim() || null;
  return {
    id: row.id,
    brandId: row.brand_id,
    brandName,
    name: row.name,
    description: row.description,
    price: money(row.price),
    category: row.category,
    imagePath: row.image_path,
    // Shop / public UI always use display image_path (or external image_url override).
    // Measurement photos never become the catalog thumbnail.
    imageUrl: external
      ? brandImageUrl(external)
      : brandImageUrl(row.image_path, row.updated_at),
    subcategory: row.subcategory ?? null,
    primaryColor: row.primary_color ?? null,
    secondaryColors: row.secondary_colors ?? [],
    formality: row.formality ?? null,
    gender: row.gender ?? null,
    styleTags: row.style_tags ?? [],
    sizes: row.sizes ?? [],
    correctedFields: row.corrected_fields ?? [],
    pattern: row.pattern ?? null,
    temperatureMinC:
      typeof row.temperature_min_c === 'number' ? row.temperature_min_c : null,
    temperatureMaxC:
      typeof row.temperature_max_c === 'number' ? row.temperature_max_c : null,
    jewelryKind: asJewelryKind(row.jewelry_kind),
    necklaceLengthMm:
      typeof row.necklace_length_mm === 'number' ? row.necklace_length_mm : null,
    necklaceWidthMm:
      typeof row.necklace_width_mm === 'number' ? row.necklace_width_mm : null,
    pendantDiameterMm:
      typeof row.pendant_diameter_mm === 'number'
        ? row.pendant_diameter_mm
        : null,
    measureImagePath: row.measure_image_path ?? null,
    tryOnAssetUrl: row.try_on_asset_url ?? null,
    tryOnEnabled: Boolean(row.try_on_enabled),
    measureConfidence:
      typeof row.measure_confidence === 'number' ? row.measure_confidence : null,
    measureStatus: asMeasureStatus(row.measure_status),
    measureModelVersion: row.measure_model_version ?? null,
    isActive: row.is_active,
    isFeatured: Boolean(row.is_featured),
    featuredAt: row.featured_at ?? null,
    affiliateUrl: row.affiliate_url ?? null,
    salePrice: money(row.sale_price ?? null),
    saleStartsAt: row.sale_starts_at ?? null,
    saleEndsAt: row.sale_ends_at ?? null,
    hiddenByAdmin: Boolean(row.hidden_by_admin),
    hiddenReason: row.hidden_reason ?? null,
    hiddenBy: row.hidden_by ?? null,
    hiddenAt: row.hidden_at ?? null,
    outOfStock: Boolean(row.out_of_stock),
    // Before the photo check existed, every product was shown.
    photoStatus: row.photo_status ?? 'approved',
    photoReasons: row.photo_reasons ?? [],
    photoTips: row.photo_tips ?? [],
    photoCheckedAt: row.photo_checked_at ?? null,
    photoCheckRequested: Boolean(row.photo_check_requested),
    updatedAt: row.updated_at,
  };
}

/** Public Shop catalog: display + try-on eligibility only — no measure paths or AI metadata. */
export function mapProductForShop(
  row: BrandProductRow,
  brandName: string,
): CatalogProduct {
  const product = mapProduct(row, brandName);
  return {
    ...product,
    measureImagePath: null,
    tryOnAssetUrl: null,
    measureConfidence: null,
    measureStatus: null,
    measureModelVersion: null,
    necklaceLengthMm: null,
    necklaceWidthMm: null,
    pendantDiameterMm: null,
    affiliateUrl: product.affiliateUrl,
    // Keep jewelryKind + tryOnEnabled for Shop/AR eligibility; strip measure internals.
  };
}

type JoinedProduct = BrandProductRow & {
  brands: { name: string } | { name: string }[] | null;
};

function brandNameFromJoin(brands: JoinedProduct['brands']) {
  if (Array.isArray(brands)) return brands[0]?.name ?? 'Brand';
  return brands?.name ?? 'Brand';
}

export async function fetchActiveBrands() {
  const { data, error } = await supabase
    .from('brands')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true });

  if (error) throw error;
  return (data ?? []).map(mapBrand);
}

export async function fetchAllBrands() {
  const { data, error } = await supabase
    .from('brands')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []).map(mapBrand);
}

export async function fetchBrand(brandId: string) {
  const { data, error } = await supabase
    .from('brands')
    .select('*')
    .eq('id', brandId)
    .maybeSingle();

  if (error) throw error;
  return data ? mapBrand(data) : null;
}

export async function fetchActiveBrandProducts(brandId: string) {
  const { data, error } = await supabase
    .from('brand_products')
    .select('*, brands!inner(name)')
    .eq('brand_id', brandId)
    .eq('is_active', true)
    .eq('hidden_by_admin', false)
    .order('created_at', { ascending: false });

  if (error) throw error;
  const products = ((data ?? []) as unknown as JoinedProduct[]).map((row) =>
    mapProductForShop(row, brandNameFromJoin(row.brands)),
  );
  rememberProducts(products);
  return products;
}

export async function fetchActiveCatalog() {
  const { data, error } = await supabase
    .from('brand_products')
    .select('*, brands!inner(name, is_active)')
    .eq('is_active', true)
    .eq('hidden_by_admin', false)
    .eq('photo_status', 'approved')
    .eq('brands.is_active', true)
    .order('created_at', { ascending: false });

  if (error) throw error;
  const products = ((data ?? []) as unknown as JoinedProduct[]).map((row) =>
    mapProductForShop(row, brandNameFromJoin(row.brands)),
  );
  rememberProducts(products);
  return products;
}

export const FEATURED_LIMIT = 4;

export async function setProductFeatured(productId: string, featured: boolean) {
  const { data, error } = await supabase
    .from('brand_products')
    .update({ is_featured: featured })
    .eq('id', productId)
    .select('*, brands(name)')
    .single();

  if (error) {
    if ((error.message ?? '').includes('featured_limit_reached')) {
      throw new Error('Unfeature one to feature this.');
    }
    throw error;
  }

  const row = data as unknown as JoinedProduct;
  return mapProduct(row, brandNameFromJoin(row.brands));
}

export async function fetchFeaturedProducts(limit = 12) {
  const { data, error } = await supabase
    .from('brand_products')
    .select('*, brands!inner(name, is_active)')
    .eq('is_featured', true)
    .eq('is_active', true)
    .eq('hidden_by_admin', false)
    .eq('brands.is_active', true)
    .or('image_path.not.is.null,image_url.not.is.null')
    .order('featured_at', { ascending: false, nullsFirst: false })
    .limit(limit);

  if (error) throw error;
  return ((data ?? []) as unknown as JoinedProduct[])
    .map((row) => mapProductForShop(row, brandNameFromJoin(row.brands)))
    .filter((product) => product.imageUrl != null);
}

export async function fetchAllProductsForAdmin() {
  const { data, error } = await supabase
    .from('brand_products')
    .select('*, brands(name)')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return ((data ?? []) as unknown as JoinedProduct[]).map((row) =>
    mapProduct(row, brandNameFromJoin(row.brands)),
  );
}

export async function hideProductByAdmin(productId: string, reason: string) {
  const trimmed = reason.trim();
  if (!trimmed) throw new Error('Enter a reason for hiding this product.');
  const { data, error } = await supabase
    .from('brand_products')
    .update({
      hidden_by_admin: true,
      hidden_reason: trimmed,
    })
    .eq('id', productId)
    .select('*, brands(name)')
    .single();
  if (error) throw error;
  const row = data as unknown as JoinedProduct;
  return mapProduct(row, brandNameFromJoin(row.brands));
}

export async function unhideProductByAdmin(productId: string) {
  const { data, error } = await supabase
    .from('brand_products')
    .update({
      hidden_by_admin: false,
      hidden_reason: null,
    })
    .eq('id', productId)
    .select('*, brands(name)')
    .single();
  if (error) throw error;
  const row = data as unknown as JoinedProduct;
  return mapProduct(row, brandNameFromJoin(row.brands));
}

export async function setProductOutOfStock(productId: string, outOfStock: boolean) {
  const { data, error } = await supabase
    .from('brand_products')
    .update({ out_of_stock: outOfStock })
    .eq('id', productId)
    .select('*, brands(name)')
    .single();
  if (error) throw error;
  const row = data as unknown as JoinedProduct;
  return mapProduct(row, brandNameFromJoin(row.brands));
}

/** An admin overrules the photo check. A rejection needs a reason for the brand. */
export async function decideProductPhoto(
  productId: string,
  decision: { approve: true } | { approve: false; reason: PhotoNote },
) {
  const { data, error } = await supabase
    .from('brand_products')
    .update(
      decision.approve
        ? { photo_status: 'approved' as const }
        : { photo_status: 'rejected' as const, photo_reasons: [decision.reason] },
    )
    .eq('id', productId)
    .select('*, brands(name)')
    .single();
  if (error) throw error;
  const row = data as unknown as JoinedProduct;
  return mapProduct(row, brandNameFromJoin(row.brands));
}

/** Products from before the photo check. They stay visible until they are checked. */
export async function checkOlderProductPhotos() {
  const { error } = await supabase
    .from('brand_products')
    .update({ photo_check_requested: true })
    .eq('photo_status', 'approved')
    .is('photo_checked_at', null);
  if (error) throw error;
}

export async function countPhotosToReview(): Promise<number> {
  const { count, error } = await supabase
    .from('brand_products')
    .select('id', { count: 'exact', head: true })
    .eq('photo_status', 'review');
  if (error) throw error;
  return count ?? 0;
}

export type BulkProductInput = {
  name: string;
  description: string | null;
  price: number | null;
  category: string | null;
  imageUrl: string | null;
  affiliateUrl: string | null;
  salePrice: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  outOfStock: boolean;
  gender?: string | null;
  styleTags?: string[];
  sizes?: string[];
};

export async function bulkCreateProducts(
  brandId: string,
  brandName: string,
  rows: BulkProductInput[],
): Promise<CatalogProduct[]> {
  if (rows.length === 0) return [];
  const payload = rows.map((row) => ({
    brand_id: brandId,
    name: row.name.trim(),
    description: row.description?.trim() || null,
    price: row.price,
    category: row.category?.trim() || null,
    image_path: null,
    image_url: row.imageUrl?.trim() || null,
    affiliate_url: row.affiliateUrl?.trim() || null,
    sale_price: row.salePrice,
    sale_starts_at: row.saleStartsAt,
    sale_ends_at: row.saleEndsAt,
    out_of_stock: row.outOfStock,
    ...(row.gender !== undefined ? { gender: row.gender } : {}),
    ...(row.styleTags !== undefined ? { style_tags: row.styleTags } : {}),
    ...(row.sizes !== undefined ? { sizes: row.sizes } : {}),
    is_active: true,
  }));

  const { data, error } = await supabase
    .from('brand_products')
    .insert(payload)
    .select('*');
  if (error) throw error;
  const created = ((data ?? []) as BrandProductRow[]).map((row) =>
    mapProduct(row, brandName),
  );
  rememberProducts(created);
  return created;
}

export async function fetchBrandStats(brandId: string) {
  const { data, error } = await supabase.from('brand_products').select('is_active').eq('brand_id', brandId);
  if (error) throw error;
  const rows = data ?? [];
  return { total: rows.length, active: rows.filter((row) => row.is_active).length };
}

export async function fetchOwnedProducts(brandId: string, brandName: string) {
  const { data, error } = await supabase
    .from('brand_products')
    .select('*')
    .eq('brand_id', brandId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return (data ?? []).map((row) => mapProduct(row, brandName));
}

export async function pickCatalogImage(_aspect: [number, number] = [1, 1]) {
  return pickCatalogImageFromLibrary();
}

const MAX_WEB_PHOTO_BYTES = 10 * 1024 * 1024;

async function acceptPickedImage(asset: ImagePicker.ImagePickerAsset | undefined) {
  const uri = asset?.uri ?? null;
  if (!uri) return null;
  if (Platform.OS !== 'web') return uri;

  const mime = asset?.mimeType ?? '';
  if (mime && !mime.startsWith('image/')) return null;

  let size = asset?.fileSize;
  let blobType = mime;
  if (size == null || !blobType) {
    try {
      const blob = await (await fetch(uri)).blob();
      size = size ?? blob.size;
      blobType = blobType || blob.type;
    } catch {
      size = size ?? 0;
    }
  }
  if (blobType && !blobType.startsWith('image/')) return null;
  if ((size ?? 0) > MAX_WEB_PHOTO_BYTES) {
    notify('Photo too large', 'Choose a photo under 10 MB.');
    return null;
  }
  return uri;
}

export async function pickCatalogImageFromLibrary(
  _aspect: [number, number] = [1, 1],
) {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Allow photo access to upload an image.');
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.7,
    ...COMPATIBLE_PHOTO,
  });

  if (result.canceled || !result.assets[0]) return null;
  const problem = unreadablePhotoMessage(result.assets[0]);
  if (problem) throw new Error(problem);
  return acceptPickedImage(result.assets[0]);
}

export async function pickCatalogImageFromCamera(
  _aspect: [number, number] = [1, 1],
) {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Allow camera access to capture a product photo.');
    }
  }

  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    allowsEditing: false,
    quality: 0.7,
  });

  if (result.canceled || !result.assets[0]) return null;
  const problem = unreadablePhotoMessage(result.assets[0]);
  if (problem) throw new Error(problem);
  return acceptPickedImage(result.assets[0]);
}

function decodeBase64(value: string) {
  const binary = globalThis.atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function readUploadBody(uri: string) {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return { body: blob, contentType: blob.type || 'image/jpeg' };
  }
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return { body: decodeBase64(base64), contentType: 'image/jpeg' };
}

export async function uploadBrandImage(input: {
  brandId: string;
  fileName: string;
  uri: string;
  /** Optional subfolder under brandId, e.g. display | measurements */
  folder?: 'display' | 'measurements' | 'logo' | 'cover';
  onProgress?: (value: number) => void;
}) {
  input.onProgress?.(0.15);
  const upload = await readUploadBody(input.uri);
  input.onProgress?.(0.45);
  const folder = input.folder ? `${input.folder}/` : '';
  const path = `${input.brandId}/${folder}${input.fileName}`;
  const { error } = await supabase.storage.from(BRAND_IMAGE_BUCKET).upload(path, upload.body, {
    contentType: upload.contentType,
    upsert: true,
  });
  if (error) throw error;
  input.onProgress?.(0.85);
  return path;
}

export const AVATAR_BUCKET = 'avatars';

export function avatarImageUrl(path: string | null) {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function uploadAvatar(input: { userId: string; uri: string; onProgress?: (value: number) => void }) {
  input.onProgress?.(0.15);
  const upload = await readUploadBody(input.uri);
  input.onProgress?.(0.45);
  const path = `${input.userId}/avatar.jpg`;
  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, upload.body, {
    contentType: upload.contentType,
    upsert: true,
  });
  if (error) throw error;
  input.onProgress?.(1);
  return path;
}

export async function removeAvatar(userId: string) {
  await supabase.storage.from(AVATAR_BUCKET).remove([`${userId}/avatar.jpg`]);
}

export async function updateBrandProfile(input: {
  brandId: string;
  name: string;
  description: string | null;
  category?: string | null;
  website?: string | null;
  instagram?: string | null;
  contactEmail?: string | null;
  phone?: string | null;
  city?: string | null;
  country?: string | null;
  logoUri?: string | null;
  coverUri?: string | null;
  removeLogo?: boolean;
  removeCover?: boolean;
  onProgress?: (value: number) => void;
}) {
  let logoPath: string | undefined;
  let coverPath: string | undefined;
  if (input.logoUri) {
    logoPath = await uploadBrandImage({
      brandId: input.brandId,
      fileName: 'logo.jpg',
      uri: input.logoUri,
      onProgress: input.onProgress,
    });
  }
  if (input.coverUri) {
    coverPath = await uploadBrandImage({
      brandId: input.brandId,
      fileName: 'cover.jpg',
      uri: input.coverUri,
      onProgress: input.onProgress,
    });
  }
  if (input.removeLogo) {
    await supabase.storage.from(BRAND_IMAGE_BUCKET).remove([`${input.brandId}/logo.jpg`]);
  }
  if (input.removeCover) {
    await supabase.storage.from(BRAND_IMAGE_BUCKET).remove([`${input.brandId}/cover.jpg`]);
  }

  const { data, error } = await supabase
    .from('brands')
    .update({
      name: input.name,
      description: input.description,
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.website !== undefined ? { website: input.website } : {}),
      ...(input.instagram !== undefined ? { instagram: input.instagram } : {}),
      ...(input.contactEmail !== undefined ? { contact_email: input.contactEmail } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.city !== undefined ? { city: input.city } : {}),
      ...(input.country !== undefined ? { country: input.country } : {}),
      ...(logoPath ? { logo_url: logoPath } : {}),
      ...(coverPath ? { cover_url: coverPath } : {}),
      ...(input.removeLogo ? { logo_url: null } : {}),
      ...(input.removeCover ? { cover_url: null } : {}),
    })
    .eq('id', input.brandId)
    .select('*')
    .single();

  if (error) throw error;
  input.onProgress?.(1);
  return mapBrand(data);
}

export type JewelryProductFields = {
  jewelryKind: JewelryKind | null;
  subcategory: string | null;
  necklaceLengthMm: number | null;
  necklaceWidthMm: number | null;
  pendantDiameterMm: number | null;
  measureConfidence: number | null;
  measureStatus: MeasureStatus | null;
  measureModelVersion: string | null;
  /** Local URI for a dedicated measurement photo (optional). */
  measureImageUri?: string | null;
  /** When true and no measureImageUri, clear measure_image_path. */
  clearMeasureImage?: boolean;
};

function jewelryPatch(
  fields: JewelryProductFields | undefined,
  previous?: CatalogProduct | null,
) {
  if (!fields) return {};

  const incomingStatus = fields.measureStatus;
  const priorConfirmed =
    previous?.measureStatus === 'confirmed' ||
    previous?.measureStatus === 'manual';
  const incomingAccepted =
    incomingStatus === 'confirmed' || incomingStatus === 'manual';

  // Ticket §10: never replace confirmed/manual measurements with unconfirmed
  // AI detection results. Brand must explicitly confirm new values.
  if (priorConfirmed && !incomingAccepted) {
    return {
      jewelry_kind: previous?.jewelryKind ?? fields.jewelryKind,
      subcategory: previous?.subcategory ?? fields.subcategory,
      necklace_length_mm: previous?.necklaceLengthMm ?? null,
      necklace_width_mm: previous?.necklaceWidthMm ?? null,
      pendant_diameter_mm: previous?.pendantDiameterMm ?? null,
      measure_confidence: previous?.measureConfidence ?? null,
      measure_status: previous?.measureStatus ?? null,
      measure_model_version: previous?.measureModelVersion ?? null,
      try_on_enabled: computeTryOnEnabled({
        jewelryKind: previous?.jewelryKind ?? fields.jewelryKind,
        necklaceLengthMm: previous?.necklaceLengthMm ?? null,
        necklaceWidthMm: previous?.necklaceWidthMm ?? null,
        measureStatus: previous?.measureStatus ?? null,
      }),
    };
  }

  const tryOnEnabled = computeTryOnEnabled({
    jewelryKind: fields.jewelryKind,
    necklaceLengthMm: fields.necklaceLengthMm,
    necklaceWidthMm: fields.necklaceWidthMm,
    measureStatus: fields.measureStatus,
  });
  return {
    jewelry_kind: fields.jewelryKind,
    subcategory: fields.subcategory,
    necklace_length_mm: fields.necklaceLengthMm,
    necklace_width_mm: fields.necklaceWidthMm,
    pendant_diameter_mm: fields.pendantDiameterMm,
    measure_confidence: fields.measureConfidence,
    measure_status: fields.measureStatus,
    measure_model_version: fields.measureModelVersion,
    try_on_enabled: tryOnEnabled,
  };
}

export async function createProduct(input: {
  brandId: string;
  brandName: string;
  name: string;
  description: string | null;
  price: number | null;
  category: string | null;
  subcategory?: string | null;
  primaryColor?: string | null;
  pattern?: string | null;
  gender?: string | null;
  styleTags?: string[];
  sizes?: string[];
  correctedFields?: string[];
  affiliateUrl?: string | null;
  salePrice?: number | null;
  saleStartsAt?: string | null;
  saleEndsAt?: string | null;
  outOfStock?: boolean;
  imageUri: string;
  jewelry?: JewelryProductFields;
  onProgress?: (value: number) => void;
}) {
  const jewelry = isJewelryCategory(input.category)
    ? input.jewelry
    : {
        jewelryKind: null,
        subcategory: input.subcategory ?? null,
        necklaceLengthMm: null,
        necklaceWidthMm: null,
        pendantDiameterMm: null,
        measureConfidence: null,
        measureStatus: null,
        measureModelVersion: null,
      };

  const { data: created, error: insertError } = await supabase
    .from('brand_products')
    .insert({
      brand_id: input.brandId,
      name: input.name,
      description: input.description,
      price: input.price,
      category: input.category,
      image_path: null,
      is_active: true,
      affiliate_url: input.affiliateUrl?.trim() || null,
      sale_price: input.salePrice ?? null,
      sale_starts_at: input.saleStartsAt ?? null,
      sale_ends_at: input.saleEndsAt ?? null,
      out_of_stock: Boolean(input.outOfStock),
      ...(input.primaryColor !== undefined ? { primary_color: input.primaryColor } : {}),
      ...(input.pattern !== undefined ? { pattern: input.pattern } : {}),
      ...(input.gender !== undefined ? { gender: input.gender } : {}),
      ...(input.styleTags !== undefined ? { style_tags: input.styleTags } : {}),
      ...(input.sizes !== undefined ? { sizes: input.sizes } : {}),
      ...(input.correctedFields !== undefined ? { corrected_fields: input.correctedFields } : {}),
      ...jewelryPatch(jewelry),
    })
    .select('*')
    .single();
  if (insertError) throw insertError;

  let imagePath: string | null = null;
  let measurePath: string | null = null;
  try {
    imagePath = await uploadBrandImage({
      brandId: input.brandId,
      fileName: `${created.id}-${Date.now()}.jpg`,
      folder: 'display',
      uri: input.imageUri,
      onProgress: input.onProgress,
    });
    if (jewelry?.measureImageUri) {
      measurePath = await uploadBrandImage({
        brandId: input.brandId,
        fileName: `${created.id}.jpg`,
        folder: 'measurements',
        uri: jewelry.measureImageUri,
      });
    }
    const { data, error } = await supabase
      .from('brand_products')
      .update({
        image_path: imagePath,
        measure_image_path: measurePath,
      })
      .eq('id', created.id)
      .select('*')
      .single();
    if (error) throw error;
    input.onProgress?.(1);
    const product = mapProduct(data, input.brandName);
    rememberProducts([product]);
    return product;
  } catch (err) {
    const cleanup = [imagePath, measurePath].filter(Boolean) as string[];
    if (cleanup.length) {
      await supabase.storage.from(BRAND_IMAGE_BUCKET).remove(cleanup);
    }
    await supabase.from('brand_products').delete().eq('id', created.id);
    throw err;
  }
}

export async function updateProduct(input: {
  product: CatalogProduct;
  name: string;
  description: string | null;
  price: number | null;
  category: string | null;
  subcategory?: string | null;
  primaryColor?: string | null;
  pattern?: string | null;
  gender?: string | null;
  styleTags?: string[];
  sizes?: string[];
  correctedFields?: string[];
  isActive: boolean;
  affiliateUrl?: string | null;
  salePrice?: number | null;
  saleStartsAt?: string | null;
  saleEndsAt?: string | null;
  outOfStock?: boolean;
  imageUri?: string | null;
  jewelry?: JewelryProductFields;
  onProgress?: (value: number) => void;
}) {
  let imagePath = input.product.imagePath;
  if (input.imageUri) {
    imagePath = await uploadBrandImage({
      brandId: input.product.brandId,
      // A new name each time, so a new photo is always checked again.
      fileName: `${input.product.id}-${Date.now()}.jpg`,
      folder: 'display',
      uri: input.imageUri,
      onProgress: input.onProgress,
    });
  }

  let measureImagePath = input.product.measureImagePath;
  const jewelry = isJewelryCategory(input.category)
    ? input.jewelry
    : {
        jewelryKind: null,
        subcategory:
          input.subcategory !== undefined ? input.subcategory : input.product.subcategory,
        necklaceLengthMm: null,
        necklaceWidthMm: null,
        pendantDiameterMm: null,
        measureConfidence: null,
        measureStatus: null,
        measureModelVersion: null,
        clearMeasureImage: true,
      };

  if (jewelry?.measureImageUri) {
    measureImagePath = await uploadBrandImage({
      brandId: input.product.brandId,
      fileName: `${input.product.id}.jpg`,
      folder: 'measurements',
      uri: jewelry.measureImageUri,
    });
  } else if (jewelry?.clearMeasureImage || !isJewelryCategory(input.category)) {
    measureImagePath = null;
  }

  const { data, error } = await supabase
    .from('brand_products')
    .update({
      name: input.name,
      description: input.description,
      price: input.price,
      category: input.category,
      is_active: input.isActive,
      image_path: imagePath,
      // The link would still win over the photo that was just uploaded.
      ...(input.imageUri ? { image_url: null } : {}),
      measure_image_path: measureImagePath,
      ...(input.affiliateUrl !== undefined
        ? { affiliate_url: input.affiliateUrl?.trim() || null }
        : {}),
      ...(input.salePrice !== undefined ? { sale_price: input.salePrice } : {}),
      ...(input.saleStartsAt !== undefined
        ? { sale_starts_at: input.saleStartsAt }
        : {}),
      ...(input.saleEndsAt !== undefined ? { sale_ends_at: input.saleEndsAt } : {}),
      ...(input.outOfStock !== undefined ? { out_of_stock: input.outOfStock } : {}),
      ...(input.primaryColor !== undefined ? { primary_color: input.primaryColor } : {}),
      ...(input.pattern !== undefined ? { pattern: input.pattern } : {}),
      ...(input.gender !== undefined ? { gender: input.gender } : {}),
      ...(input.styleTags !== undefined ? { style_tags: input.styleTags } : {}),
      ...(input.sizes !== undefined ? { sizes: input.sizes } : {}),
      ...(input.correctedFields !== undefined ? { corrected_fields: input.correctedFields } : {}),
      ...jewelryPatch(jewelry, input.product),
    })
    .eq('id', input.product.id)
    .select('*')
    .single();

  if (error) throw error;
  input.onProgress?.(1);
  const product = mapProduct(data, input.product.brandName);
  rememberProducts([product]);
  return product;
}

const SUBCATEGORY_TO_CATEGORY: Record<string, string> = {
  't-shirt': 'tops',
  shirt: 'tops',
  polo: 'tops',
  blouse: 'tops',
  sweater: 'tops',
  hoodie: 'tops',
  jeans: 'bottoms',
  trousers: 'bottoms',
  chinos: 'bottoms',
  shorts: 'bottoms',
  skirt: 'bottoms',
  dress: 'one-piece',
  jumpsuit: 'one-piece',
  romper: 'one-piece',
  jacket: 'outerwear',
  coat: 'outerwear',
  blazer: 'outerwear',
  'trench-coat': 'outerwear',
  raincoat: 'outerwear',
  sneakers: 'footwear',
  boots: 'footwear',
  sandals: 'footwear',
  'formal-shoes': 'footwear',
  flats: 'footwear',
  heels: 'footwear',
  hat: 'accessories',
  scarf: 'accessories',
  belt: 'accessories',
  bag: 'accessories',
  gloves: 'accessories',
};

function museCategory(product: CatalogProduct) {
  const sub = (product.subcategory ?? '').toLowerCase();
  if (sub && SUBCATEGORY_TO_CATEGORY[sub]) return SUBCATEGORY_TO_CATEGORY[sub];
  const value = product.category?.toLowerCase() ?? '';
  if (value.includes('shoe')) return 'footwear';
  if (value.includes('outer') || value.includes('jacket') || value.includes('coat')) {
    return 'outerwear';
  }
  if (
    value.includes('bottom') ||
    value.includes('pant') ||
    value.includes('jean') ||
    value.includes('skirt')
  ) {
    return 'bottoms';
  }
  if (value.includes('dress') || value.includes('jumpsuit')) return 'one-piece';
  if (value.includes('bag') || value.includes('accessor')) return 'accessories';
  return 'tops';
}

function museSubcategory(product: CatalogProduct) {
  const sub = product.subcategory?.trim().toLowerCase();
  if (sub) return sub;
  const category = museCategory(product);
  if (category === 'footwear') return 'sneakers';
  if (category === 'outerwear') return 'jacket';
  if (category === 'bottoms') return 'trousers';
  if (category === 'one-piece') return 'dress';
  if (category === 'accessories') return 'bag';
  return 't-shirt';
}

const SUBCATEGORY_FORMALITY: Record<string, string> = {
  't-shirt': 'casual',
  hoodie: 'casual',
  sweatshirt: 'casual',
  'tank-top': 'casual',
  jeans: 'casual',
  shorts: 'casual',
  sneakers: 'casual',
  sandals: 'casual',
  jacket: 'casual',
  shirt: 'smart-casual',
  polo: 'smart-casual',
  blouse: 'smart-casual',
  sweater: 'smart-casual',
  chinos: 'smart-casual',
  trousers: 'smart-casual',
  flats: 'smart-casual',
  boots: 'smart-casual',
  coat: 'smart-casual',
  'trench-coat': 'smart-casual',
  dress: 'smart-casual',
  bag: 'smart-casual',
  blazer: 'work',
  'formal-shoes': 'formal',
  heels: 'formal',
  jumpsuit: 'formal',
};

function inferProductFormality(product: CatalogProduct, subcategory: string) {
  const name = product.name.toLowerCase();
  // Suit / tuxedo photos must never rank as casual complements to jeans looks.
  if (/tuxedo|suit blazer|plaid.*blazer|wool blazer/.test(name) || subcategory === 'blazer') {
    return product.formality === 'formal' ? 'formal' : 'work';
  }
  const explicit = product.formality?.trim().toLowerCase();
  if (explicit) return explicit;
  if (SUBCATEGORY_FORMALITY[subcategory]) return SUBCATEGORY_FORMALITY[subcategory];
  if (/suit|tuxedo|blazer/.test(name)) return 'formal';
  if (/jean|tee|hoodie|sneaker/.test(name)) return 'casual';
  return 'casual';
}

export function toMuseProducts(products: CatalogProduct[]): MuseGarment[] {
  return products.map((product) => {
    const category = museCategory(product);
    const subcategory = museSubcategory(product);
    const tags = (product.styleTags ?? [])
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean);
    const min =
      typeof product.temperatureMinC === 'number' ? product.temperatureMinC : -5;
    const max =
      typeof product.temperatureMaxC === 'number' ? product.temperatureMaxC : 35;
    return {
      id: product.id,
      name: product.name,
      category,
      subcategory,
      colors: {
        primary: product.primaryColor ?? 'unknown',
        ...(product.secondaryColors?.length
          ? { secondary: product.secondaryColors }
          : {}),
      },
      pattern: product.pattern ?? undefined,
      formality: inferProductFormality(product, subcategory),
      style_tags: Array.from(new Set(tags)),
      price: product.price ?? undefined,
      currency: 'USD',
      brand: product.brandName,
      in_stock: !product.outOfStock,
      source: 'marketplace' as const,
      gender: product.gender ?? 'unisex',
      temperature_range_c: { min_c: min, max_c: max },
      image_url: product.imageUrl ?? undefined,
    };
  });
}

export async function fetchMuseMarketplaceProducts() {
  return toMuseProducts(await fetchActiveCatalog());
}

export async function deleteProduct(product: CatalogProduct) {
  const { error } = await supabase.from('brand_products').delete().eq('id', product.id);
  if (error) throw error;
  if (product.imagePath) {
    await supabase.storage.from(BRAND_IMAGE_BUCKET).remove([product.imagePath]);
  }
  productsById.delete(product.id);
}
