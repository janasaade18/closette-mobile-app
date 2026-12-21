export function isBrandBuyUrl(url: string | null | undefined): boolean {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return trimmed.length <= 2048 && /^https:\/\/\S+$/i.test(trimmed);
}
