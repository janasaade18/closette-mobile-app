export type SaleCandidate = {
  price: number | null;
  salePrice?: number | null;
  saleStartsAt?: string | null;
  saleEndsAt?: string | null;
};

function parseTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function hasValidSaleNumbers(product: SaleCandidate): boolean {
  return (
    typeof product.price === 'number' &&
    Number.isFinite(product.price) &&
    typeof product.salePrice === 'number' &&
    Number.isFinite(product.salePrice) &&
    product.salePrice > 0 &&
    product.salePrice < product.price
  );
}

/**
 * Single shared sale helper used across Shop, product sheets, brand pages,
 * and portal views. Returns true only while now is within [saleStartsAt, saleEndsAt].
 */
export function isOnSale(
  product: SaleCandidate | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!product || !hasValidSaleNumbers(product)) return false;
  const start = parseTimestamp(product.saleStartsAt);
  const end = parseTimestamp(product.saleEndsAt);
  if (start == null || end == null || end <= start) return false;
  const t = now.getTime();
  return t >= start && t <= end;
}

export function isSaleScheduled(
  product: SaleCandidate | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!product || !hasValidSaleNumbers(product)) return false;
  const start = parseTimestamp(product.saleStartsAt);
  const end = parseTimestamp(product.saleEndsAt);
  if (start == null || end == null || end <= start) return false;
  return now.getTime() < start;
}

export function effectivePrice(
  product: SaleCandidate | null | undefined,
  now: Date = new Date(),
): number | null {
  if (!product) return null;
  if (isOnSale(product, now) && typeof product.salePrice === 'number') {
    return product.salePrice;
  }
  return product.price;
}

export function validateSaleInput(input: {
  regularPrice: number | null;
  salePriceText: string;
  saleStartsAtText: string;
  saleEndsAtText: string;
}):
  | {
      ok: true;
      salePrice: number | null;
      saleStartsAt: string | null;
      saleEndsAt: string | null;
    }
  | { ok: false; error: string } {
  const sp = input.salePriceText.trim();
  const sStart = input.saleStartsAtText.trim();
  const sEnd = input.saleEndsAtText.trim();

  if (!sp && !sStart && !sEnd) {
    return { ok: true, salePrice: null, saleStartsAt: null, saleEndsAt: null };
  }

  if (!sp || !sStart || !sEnd) {
    return {
      ok: false,
      error: 'Enter sale price, start date, and end date (or remove the sale).',
    };
  }

  const parsedSale = Number(sp);
  if (!Number.isFinite(parsedSale) || parsedSale <= 0) {
    return { ok: false, error: 'Sale price must be above zero.' };
  }

  if (input.regularPrice == null || !Number.isFinite(input.regularPrice)) {
    return { ok: false, error: 'Set a regular price before adding a sale.' };
  }

  if (parsedSale >= input.regularPrice) {
    return { ok: false, error: 'Sale price must be lower than the regular price.' };
  }

  const startMs = Date.parse(sStart);
  const endMs = Date.parse(sEnd);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return { ok: false, error: 'Enter valid start and end dates (YYYY-MM-DD).' };
  }

  // If the user enters a plain YYYY-MM-DD date for the end, treat it as end of that UTC day.
  const startIso = /^\d{4}-\d{2}-\d{2}$/.test(sStart)
    ? `${sStart}T00:00:00.000Z`
    : new Date(startMs).toISOString();
  const endIso = /^\d{4}-\d{2}-\d{2}$/.test(sEnd)
    ? `${sEnd}T23:59:59.999Z`
    : new Date(endMs).toISOString();

  if (Date.parse(endIso) <= Date.parse(startIso)) {
    return { ok: false, error: 'Sale end date must be after the start date.' };
  }

  return {
    ok: true,
    salePrice: parsedSale,
    saleStartsAt: startIso,
    saleEndsAt: endIso,
  };
}
