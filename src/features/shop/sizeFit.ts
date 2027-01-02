export type SizeFit = 'fits' | 'not_in_size' | null;
export type SizeKind = 'top' | 'bottom' | null;

export type SizeFitProduct = {
  category?: string | null;
  subcategory?: string | null;
  sizes?: readonly string[] | null;
};

export type SizeFitProfile = {
  top_size?: string | null;
  bottom_size?: string | null;
};

const TOP_CATEGORIES = new Set([
  'tops',
  'top',
  'outerwear',
  'dresses',
  'dress',
  'one-piece',
  'one_piece',
]);

const BOTTOM_CATEGORIES = new Set(['bottoms', 'bottom']);

const NON_SIZED_CATEGORIES = new Set([
  'shoes',
  'footwear',
  'bags',
  'bag',
  'accessories',
  'accessory',
  'jewelry',
]);

const TOP_SUBCATEGORIES = new Set([
  'dress',
  'jumpsuit',
  'romper',
  'jacket',
  'coat',
  'blazer',
  'trench-coat',
  'trench coat',
  'raincoat',
  'cardigan',
  'vest',
  'shirt',
  't-shirt',
  'tshirt',
  'tee',
  'polo',
  'blouse',
  'sweater',
  'hoodie',
  'sweatshirt',
  'tank-top',
  'tank top',
  'tank',
  'top',
  'pullover',
  'knitwear',
  'parka',
  'windbreaker',
]);

const BOTTOM_SUBCATEGORIES = new Set([
  'jeans',
  'trousers',
  'pants',
  'chinos',
  'skirt',
  'shorts',
  'leggings',
  'joggers',
  'sweatpants',
  'culottes',
  'slacks',
  'cargos',
]);

export function sizeKind(product: SizeFitProduct): SizeKind {
  const category = (product.category ?? '').trim().toLowerCase();
  if (category) {
    if (TOP_CATEGORIES.has(category)) return 'top';
    if (BOTTOM_CATEGORIES.has(category)) return 'bottom';
    if (NON_SIZED_CATEGORIES.has(category)) return null;
    return null;
  }

  const subcategory = (product.subcategory ?? '').trim().toLowerCase();
  if (!subcategory) return null;
  if (TOP_SUBCATEGORIES.has(subcategory)) return 'top';
  if (BOTTOM_SUBCATEGORIES.has(subcategory)) return 'bottom';
  return null;
}

export function sizeFit(
  product: SizeFitProduct,
  profile: SizeFitProfile | null | undefined,
): SizeFit {
  const kind = sizeKind(product);
  if (!kind) return null;

  const rawWanted = kind === 'top' ? profile?.top_size : profile?.bottom_size;
  const wanted = (rawWanted ?? '').trim().toLowerCase();
  if (!wanted) return null;

  const sizes = (product.sizes ?? [])
    .map((size) => size.trim().toLowerCase())
    .filter(Boolean);
  if (sizes.length === 0) return null;

  return sizes.includes(wanted) ? 'fits' : 'not_in_size';
}

/**
 * Leaves out what doesn't come in the user's size, so Muse never builds an
 * outfit around it. Pieces without sizes, and people who gave none, pass.
 */
export function inMySize<T extends SizeFitProduct>(
  products: readonly T[],
  profile: SizeFitProfile | null | undefined,
): T[] {
  return products.filter((product) => sizeFit(product, profile) !== 'not_in_size');
}

function fitRank(fit: SizeFit): number {
  if (fit === 'fits') return 0;
  if (fit === 'not_in_size') return 2;
  return 1;
}

/**
 * Stable sort: 'fits' first, then null, then 'not_in_size'.
 * Preserves original order within each group and never removes any item.
 */
export function sortBySizeFit<T>(
  items: readonly T[],
  getFit: (item: T) => SizeFit,
): T[] {
  return items
    .map((item, index) => ({ item, index, rank: fitRank(getFit(item)) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}
