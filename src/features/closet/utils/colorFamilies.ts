/**
 * Color families (green) and the shades inside them (lime).
 *
 * The server names the color of a new photo. This copy of its table is used to
 * name a piece again when the user picks another family, and to group pieces
 * that were saved before families existed. The table comes from the backend's
 * ml/garment/color_pattern/color_families.json; change both together. The
 * golden test in __tests__/colorFamilies.test.ts catches a difference.
 */

export const COLOR_FAMILIES = {
  white: {
    white: ['#FAFAFA', '#E6E6E8', '#CCCDD1'],
    'off-white': ['#F0ECE0', '#E0DCD0', '#FEFEE8'],
  },
  grey: {
    'light grey': ['#BCBDC0', '#ACADB0'],
    grey: ['#8C8D90', '#707174', '#A0A1A3', '#8A8F98', '#8F8B86'],
    charcoal: ['#48494D', '#55565A', '#4A4F56'],
  },
  black: {
    black: ['#141414', '#000000', '#2B2B2D', '#1A1C22', '#241F1E', '#333336'],
  },
  beige: {
    beige: ['#D6C4A8', '#C8B79C', '#C2B8A3', '#E0D0B8'],
    cream: ['#F5ECD2', '#F7EBC8', '#F3E3CB'],
    tan: ['#B89266', '#C4A47C', '#CDAA7D'],
    khaki: ['#A89878', '#B5A67E'],
  },
  brown: {
    brown: ['#6E462A', '#7E5232', '#5E4634', '#8A6242', '#8A5C1A', '#7A4818'],
    'light brown': ['#A0744A', '#9A7B5E'],
    chocolate: ['#3E2418', '#4A2E1E', '#3B2C24', '#3C0A04'],
  },
  red: {
    red: ['#C4242A', '#E0201C', '#A81C20', '#D83A3A', '#DC4C48'],
    burgundy: ['#6E1828', '#561A26', '#7E2234'],
    brick: ['#A03A2C', '#8E2E22'],
  },
  orange: {
    orange: ['#F08020', '#F5921E', '#E0661A', '#FF7F0E'],
    rust: ['#B04E1E', '#C05A24'],
    peach: ['#F8B48C', '#F0A070'],
    coral: ['#F47058', '#F88468'],
  },
  yellow: {
    yellow: ['#F4D434', '#FFE81A', '#F0C420', '#DCC04C', '#F0F020'],
    'pale yellow': ['#F8EE98', '#F4E47C', '#FEFC76', '#FCFCA0'],
    mustard: ['#C89A2A', '#B8902C', '#D4A82C', '#BCA050'],
  },
  green: {
    green: ['#2E8240', '#3C9A4A', '#22A03C', '#4C8C54'],
    'light green': ['#98DC90', '#B0D680', '#7CC87C'],
    lime: ['#B4D83C', '#8CD42C', '#C8E05A', '#A0C828', '#D0F038'],
    mint: ['#A4DCBC', '#8CD4A8', '#B8E4C8'],
    sage: ['#9CAA88', '#869878', '#B0BC9C'],
    olive: ['#60662A', '#78803A', '#6A6A34', '#4C5228', '#80821E'],
    'dark green': ['#1C4A2C', '#143820', '#26503A'],
  },
  blue: {
    blue: ['#285AB4', '#2C6CC8', '#1E4AA0', '#3A5CD0', '#1414E0', '#1240F0', '#2010D0', '#3830F0', '#0A10A8'],
    'light blue': ['#82BEE6', '#A8CCEC', '#9CB8E4', '#70B0E8', '#D2F2FA', '#C6EEF0', '#C4D8F4'],
    denim: ['#5A7CA8', '#46648C', '#6E8CB4'],
    navy: ['#1C2A5C', '#141E40', '#24345C', '#1A2438', '#04044E', '#080870', '#101C50'],
    teal: ['#14808A', '#1C6470', '#2A8C94'],
    turquoise: ['#40C8C8', '#5CD4D0', '#78D4CC'],
  },
  purple: {
    purple: ['#6E3296', '#8038B0', '#5A2A7C', '#8450A8', '#A41CF4', '#C010F8'],
    lavender: ['#BEAADC', '#A890D0', '#C8B4E4', '#B07CC4', '#DCA8E0', '#E4E2F8'],
    plum: ['#5C2850', '#6E3460', '#48204A'],
  },
  pink: {
    pink: ['#F09CBC', '#F4A8B8', '#F084AC', '#FA7A84', '#F07CD8', '#DC88D4'],
    'light pink': ['#F6D0D8', '#F0C0C8'],
    'hot pink': ['#E8308C', '#F04CA0', '#D42478'],
    'dusty pink': ['#C48890', '#B87880', '#D09C9C'],
  },
} as const satisfies Record<string, Record<string, readonly string[]>>;

export type ColorFamily = keyof typeof COLOR_FAMILIES;

/** In the order they are shown. */
export const FAMILY_ORDER: readonly ColorFamily[] = [
  'white',
  'beige',
  'brown',
  'grey',
  'black',
  'blue',
  'green',
  'yellow',
  'orange',
  'red',
  'pink',
  'purple',
];

export type GarmentColor = {
  /** The shade: "lime". */
  name: string;
  family: ColorFamily;
  hex: string;
  proportion?: number;
};

/** A color as it is stored; older pieces have no family. */
export type StoredColor = {
  name?: string;
  family?: string;
  hex?: string;
  proportion?: number;
};

type Lab = readonly [number, number, number];
type Sample = { family: ColorFamily; shade: string; lab: Lab };

// Lightness counts less than hue, because most of it is light and shadow.
const LIGHTNESS_WEIGHT = 0.7;
const HEX = /^#[0-9a-f]{6}$/i;
const OLD_NAMES: Record<string, string> = { 'sky blue': 'light blue' };
/** Old results listed shadows as extra colors, so small ones are dropped. */
const OLD_SECOND_COLOR_SHARE = 0.15;

function hexToLab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const f = (value: number) =>
    value > (6 / 29) ** 3 ? Math.cbrt(value) : value / (3 * (6 / 29) ** 2) + 4 / 29;
  const x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
  const z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const SAMPLES: Sample[] = [];
const SHADES = new Map<string, { family: ColorFamily; swatch: string }>();
for (const [family, shades] of Object.entries(COLOR_FAMILIES)) {
  for (const [shade, samples] of Object.entries(shades as Record<string, readonly string[]>)) {
    SHADES.set(shade, { family: family as ColorFamily, swatch: samples[0] });
    for (const sample of samples) {
      SAMPLES.push({ family: family as ColorFamily, shade, lab: hexToLab(sample) });
    }
  }
}

export function isColorFamily(value: string | null | undefined): value is ColorFamily {
  return Boolean(value) && Object.prototype.hasOwnProperty.call(COLOR_FAMILIES, value as string);
}

/** The family and shade of a hex color. With `family`, the nearest shade inside it. */
export function nameColor(hex: string, family?: ColorFamily) {
  const [l, a, b] = hexToLab(hex);
  let best: Sample | null = null;
  let bestDistance = Infinity;
  for (const sample of SAMPLES) {
    if (family && sample.family !== family) continue;
    const distance =
      ((sample.lab[0] - l) * LIGHTNESS_WEIGHT) ** 2 +
      (sample.lab[1] - a) ** 2 +
      (sample.lab[2] - b) ** 2;
    if (distance < bestDistance) {
      best = sample;
      bestDistance = distance;
    }
  }
  return { family: best!.family, shade: best!.shade };
}

export function familySwatch(family: ColorFamily) {
  return SHADES.get(family)!.swatch;
}

export function shadeSwatch(shade: string) {
  return SHADES.get(shade)?.swatch ?? null;
}

/** A stored color with its family and shade filled in, or null if it can't be read. */
export function readColor(stored: StoredColor | null | undefined): GarmentColor | null {
  if (!stored) return null;
  const rawName = stored.name?.trim().toLowerCase() ?? '';
  const name = OLD_NAMES[rawName] ?? rawName;
  const known = SHADES.get(name);
  const hex = stored.hex && HEX.test(stored.hex) ? stored.hex.toUpperCase() : null;
  const share = stored.proportion === undefined ? {} : { proportion: stored.proportion };

  if (isColorFamily(stored.family) && known?.family === stored.family) {
    return { name, family: stored.family, hex: hex ?? known.swatch, ...share };
  }
  if (hex) {
    const named = nameColor(hex, isColorFamily(stored.family) ? stored.family : undefined);
    return { name: named.shade, family: named.family, hex, ...share };
  }
  return known ? { name, family: known.family, hex: known.swatch, ...share } : null;
}

type StoredColors = {
  primary?: StoredColor;
  secondary?: StoredColor[];
  is_multicolor?: boolean;
};

/** A garment's stored colors with families filled in and repeats removed. */
export function readGarmentColors<T extends StoredColors>(colors: T | null | undefined): T | null {
  const primary = readColor(colors?.primary);
  if (!colors || !primary) return colors ?? null;
  if (colors.primary?.family) return { ...colors, primary };

  const seen = new Set<string>([primary.family]);
  const secondary = (colors.secondary ?? [])
    .map(readColor)
    .filter((color): color is GarmentColor => {
      if (!color || seen.has(color.family)) return false;
      if ((color.proportion ?? 1) < OLD_SECOND_COLOR_SHARE) return false;
      seen.add(color.family);
      return true;
    });
  return { ...colors, primary, secondary, is_multicolor: secondary.length > 0 };
}

/**
 * The color after the user picked a family. The shade follows from the photo:
 * a yellowish shirt moved to green becomes lime.
 */
export function withFamily(
  detected: StoredColor | null | undefined,
  family: ColorFamily,
): GarmentColor {
  const current = readColor(detected);
  if (current?.family === family) return current;
  const shade = current ? nameColor(current.hex, family).shade : family;
  return {
    name: shade,
    family,
    // The photo's hex belongs to the family the user said was wrong.
    hex: shadeSwatch(shade) ?? familySwatch(family),
    ...(current?.proportion === undefined ? {} : { proportion: current.proportion }),
  };
}

function capitalized(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** "Green · Lime", or just "Green" for the plain shade. */
export function colorLabel(color: { family: string; name: string }) {
  return color.name === color.family
    ? capitalized(color.family)
    : `${capitalized(color.family)} · ${capitalized(color.name)}`;
}

export function shadeLabel(shade: string) {
  return capitalized(shade);
}
