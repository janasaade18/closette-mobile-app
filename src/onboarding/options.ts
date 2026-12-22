/** The choices offered in onboarding and in Settings, under Style & fit. */
export const STYLES = [
  'Minimal',
  'Streetwear',
  'Smart casual',
  'Sporty',
  'Classic',
  'Boho',
  'Y2K',
  'Modest',
  'Elegant',
  'Vintage',
];

export const COLORS = ['black', 'white', 'navy', 'beige', 'grey', 'brown', 'olive', 'blue', 'cream'];

export const OCCASIONS = ['Work', 'Uni', 'Going out', 'Gym', 'Events', 'Travel'];

export const SIZES = ['XS', 'S', 'M', 'L', 'XL'];

/** What's wrong with a height in cm, or null. Empty is fine. */
export function heightProblem(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  if (!/^\d+(\.\d+)?$/.test(trimmed) || value < 100 || value > 250) {
    return 'Enter a height between 100 and 250 cm.';
  }
  return null;
}
