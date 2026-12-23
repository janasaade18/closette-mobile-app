/** Sizes are saved as "M" or "39". Shoes are shown as "EU 39". */
export function sizeLabel(size: string): string {
  return /^\d/.test(size.trim()) ? `EU ${size.trim()}` : size;
}
