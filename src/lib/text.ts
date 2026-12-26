/** "navy jeans" becomes "Navy jeans". */
export function upperFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
