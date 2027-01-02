import type { GarmentFit } from '@/features/closet/fit';

import type { PhotoNote, PhotoStatus } from './photoCheck';

export const PRODUCT_CATEGORIES = [
  'Shoes',
  'Tops',
  'Bottoms',
  'Outerwear',
  'Dresses',
  'Bags',
  'Accessories',
] as const;

/** What a brand can pick under Accessories. The values are the names Muse and the photo check use. */
export const ACCESSORY_TYPES = [
  { label: 'Necklace', value: 'necklace' },
  { label: 'Earrings', value: 'earrings' },
  { label: 'Hat', value: 'hat' },
  { label: 'Scarf', value: 'scarf' },
  { label: 'Belt', value: 'belt' },
  { label: 'Gloves', value: 'gloves' },
  { label: 'Other', value: 'other-accessories' },
] as const;

/** Older products may still say "Jewelry". Jewelry is part of Accessories. */
export function productCategory(category: string | null | undefined): string | null {
  const value = category?.trim();
  if (!value) return null;
  return value.toLowerCase() === 'jewelry' ? 'Accessories' : value;
}

export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number];

export const BRAND_CATEGORIES = ['Clothing', 'Shoes', 'Accessories', 'Mixed'] as const;
export type BrandCategory = (typeof BRAND_CATEGORIES)[number];

export type CatalogBrand = {
  id: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  coverUrl: string | null;
  website: string | null;
  instagram: string | null;
  contactEmail: string | null;
  phone: string | null;
  city: string | null;
  country: string | null;
  category: string | null;
  ownerUserId: string;
  isActive: boolean;
  createdAt: string;
};

export type CatalogProduct = {
  id: string;
  brandId: string;
  brandName: string;
  name: string;
  description: string | null;
  price: number | null;
  category: string | null;
  imagePath: string | null;
  imageUrl: string | null;
  subcategory: string | null;
  primaryColor: string | null;
  secondaryColors: string[];
  formality: string | null;
  gender: string | null;
  styleTags: string[];
  sizes: string[];
  correctedFields: string[];
  pattern: string | null;
  fit: GarmentFit | null;
  temperatureMinC: number | null;
  temperatureMaxC: number | null;
  isActive: boolean;
  isFeatured: boolean;
  featuredAt: string | null;
  salePrice: number | null;
  saleStartsAt: string | null;
  saleEndsAt: string | null;
  hiddenByAdmin: boolean;
  hiddenReason: string | null;
  hiddenBy: string | null;
  hiddenAt: string | null;
  outOfStock: boolean;
  /** Only approved products are shown to shoppers. */
  photoStatus: PhotoStatus;
  photoReasons: PhotoNote[];
  photoTips: PhotoNote[];
  photoCheckedAt: string | null;
  /** An admin asked for another check. The product stays visible meanwhile. */
  photoCheckRequested: boolean;
  updatedAt: string;
};

export function formatPrice(price: number | null | undefined) {
  if (price == null || Number.isNaN(price)) return '';
  return `$${price % 1 === 0 ? price.toFixed(0) : price.toFixed(2)}`;
}
