import type { PhotoNote, PhotoStatus } from './photoCheck';

export const PRODUCT_CATEGORIES = [
  'Shoes',
  'Tops',
  'Bottoms',
  'Outerwear',
  'Dresses',
  'Bags',
  'Accessories',
  'Jewelry',
] as const;

export type MeasureStatus =
  | 'pending'
  | 'detected'
  | 'confirmed'
  | 'manual'
  | 'failed';

export type JewelryKind = 'necklace';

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
  temperatureMinC: number | null;
  temperatureMaxC: number | null;
  jewelryKind: JewelryKind | null;
  necklaceLengthMm: number | null;
  necklaceWidthMm: number | null;
  pendantDiameterMm: number | null;
  measureImagePath: string | null;
  tryOnAssetUrl: string | null;
  tryOnEnabled: boolean;
  measureConfidence: number | null;
  measureStatus: MeasureStatus | null;
  measureModelVersion: string | null;
  isActive: boolean;
  isFeatured: boolean;
  featuredAt: string | null;
  affiliateUrl: string | null;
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

export function isJewelryCategory(category: string | null | undefined) {
  return (category ?? '').trim().toLowerCase() === 'jewelry';
}

export function computeTryOnEnabled(input: {
  jewelryKind: JewelryKind | null;
  necklaceLengthMm: number | null;
  necklaceWidthMm: number | null;
  measureStatus: MeasureStatus | null;
}) {
  return (
    input.jewelryKind === 'necklace' &&
    typeof input.necklaceLengthMm === 'number' &&
    input.necklaceLengthMm > 0 &&
    typeof input.necklaceWidthMm === 'number' &&
    input.necklaceWidthMm > 0 &&
    (input.measureStatus === 'confirmed' || input.measureStatus === 'manual')
  );
}

export function formatPrice(price: number | null | undefined) {
  if (price == null || Number.isNaN(price)) return '';
  return `$${price % 1 === 0 ? price.toFixed(0) : price.toFixed(2)}`;
}
