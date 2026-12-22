import type { CatalogProduct } from './types';

export type PhotoStatus = 'pending' | 'approved' | 'rejected' | 'review';

/** Why a photo was turned down, in words for the brand. */
export type PhotoNote = { code: string; message: string };

export type PhotoState = {
  label: string;
  tone: 'good' | 'bad' | 'waiting';
  /** What the brand should know or do next. */
  detail: string | null;
};

type PhotoFields = Pick<CatalogProduct, 'photoStatus' | 'photoReasons' | 'photoTips' | 'imageUrl'>;

export function photoState(product: PhotoFields): PhotoState {
  if (!product.imageUrl) {
    return { label: 'Needs a photo', tone: 'bad', detail: 'Add a photo so this product can go on the app.' };
  }
  const reasons = product.photoReasons.map((reason) => reason.message).join(' ');
  switch (product.photoStatus) {
    case 'approved':
      return { label: 'Approved', tone: 'good', detail: product.photoTips.map((tip) => tip.message).join(' ') || null };
    case 'rejected':
      return { label: 'Rejected', tone: 'bad', detail: reasons || 'Upload a different photo.' };
    case 'review':
      return {
        label: 'Closette is reviewing',
        tone: 'waiting',
        detail: `${reasons} Closette will take a look, or upload a clearer photo.`.trim(),
      };
    default:
      return { label: 'Checking photo', tone: 'waiting', detail: 'It goes on the app once the photo is approved.' };
  }
}

export function countPhotos(products: PhotoFields[]) {
  const count = { approved: 0, rejected: 0, review: 0, pending: 0, missing: 0 };
  for (const product of products) {
    count[product.imageUrl ? product.photoStatus : 'missing'] += 1;
  }
  return count;
}

/** "12 approved · 3 rejected · 1 being checked", without the zeros. */
export function photoSummary(products: PhotoFields[]): string {
  const count = countPhotos(products);
  return [
    `${count.approved} approved`,
    count.rejected && `${count.rejected} rejected`,
    count.review && `${count.review} in review`,
    count.pending && `${count.pending} being checked`,
    count.missing && `${count.missing} without a photo`,
  ]
    .filter(Boolean)
    .join(' · ');
}

/** What an admin can pick when turning a photo down. */
export const REJECT_REASONS: PhotoNote[] = [
  { code: 'full_outfit', message: 'This shows a full outfit. Use a photo of this product alone.' },
  { code: 'several_items', message: 'There is more than one item. Use a photo of this product alone.' },
  { code: 'category_mismatch', message: 'The photo does not match the category you chose.' },
  { code: 'unclear', message: 'The product is hard to see. Use a clear photo with a plain background.' },
];
