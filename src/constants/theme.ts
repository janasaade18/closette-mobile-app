/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    primary: '#12263F',
    text: '#12263F',
    background: '#F5F7FB',
    backgroundElement: '#FFFFFF',
    backgroundSelected: '#E7EEF6',
    textSecondary: '#6E7C90',
    border: '#E4E8EF',
    onPrimary: '#FFFFFF',
    sand: '#E7D5B8',
    bubble: '#D7E2F0',
    canvas: '#F5F7FB',
    navySoft: '#1C3558',
    onPrimaryMuted: '#D5DEEA',
    outlineOnNavy: '#8EA0B8',
    slate: '#7E93AB',
    navySwatch: '#14213F',
    cameraNavy: '#12213F',
    blueSlate: '#5D7195',
    olive: '#6C7E50',
    rust: '#BE5538',
    softBlue: '#DDE5F2',
    softBlueAlt: '#DEE5F2',
    outlineBlue: '#DCE4F1',
    borderBlue: '#D8DFEB',
    warmOrb: '#EAE4DE',
    coolOrb: '#E5EAF4',
    oliveTile: '#E8EDDF',
    rose: '#EAB5AE',
    cream: '#EFE5D6',
    sandTile: '#F0E8DA',
    rustTile: '#F4E1D8',
    shoeSole: '#F7F8FC',
    bannerNavy: '#243652',
    mutedNavy: '#1C3558',
    mutedOnPrimary: '#E1E7F0',
    shadow: '#101C38',
    cameraOverlay: 'rgba(18, 33, 63, 0.48)',
    cameraControl: 'rgba(255,255,255,0.14)',
    cameraControlSoft: 'rgba(255,255,255,0.15)',
    cameraControlStrong: 'rgba(255,255,255,0.16)',
    blueAccent: '#208AEF',
    blueLink: '#3c87f7',
    blueGradientStart: '#3C9FFE',
    blueGradientEnd: '#0274DF',
    accentCharcoal: '#5C6B73',
    accentForest: '#3D5A4C',
    accentTerracotta: '#8C4A3A',
    accentPlum: '#6F5B7E',
    accentRose: '#B66A73',
    accentAmber: '#C28B4A',
    warningBg: '#FFF4DC',
    warningText: '#6B4A00',
    warningBorder: '#F0C96A',
  },

  dark: {
    primary: '#12263F',
    text: '#F5F7FB',
    background: '#0C1726',
    backgroundElement: '#18283C',
    backgroundSelected: '#24384F',
    textSecondary: '#B7C3D1',
    border: '#2C4158',
    onPrimary: '#FFFFFF',
    sand: '#E7D5B8',
    bubble: '#D7E2F0',
    canvas: '#0C1726',
    navySoft: '#1C3558',
    onPrimaryMuted: '#D5DEEA',
    outlineOnNavy: '#8EA0B8',
    slate: '#7E93AB',
    warningBg: '#FFF4DC',
    warningText: '#6B4A00',
    warningBorder: '#F0C96A',
  },
} as const;
export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

/**
 * The phone app looks like the inside of a closet: navy walls, ivory lining, brass and oak.
 * On navy use `ivory` and `muted` for text. On ivory use `ink` and `mutedInk`.
 */
export const Closet = {
  night: '#0A1830',
  navy: '#11264A',
  panel: '#1A3462',
  edge: '#2D4B80',
  ivory: '#F6F0E4',
  muted: '#AEBBD1',

  lining: '#FBF7EE',
  linen: '#E8DDCA',
  paper: '#FFFFFF',
  ink: '#11264A',
  mutedInk: '#5D6880',

  brass: '#D8AE62',
  brassLight: '#F2D9A2',
  brassInk: '#8A6528',
  oak: '#BF8A57',

  rust: '#E08A6B',
  rustInk: '#A8452B',
  olive: '#A9BE8C',
  oliveInk: '#55692F',

  brassTint: 'rgba(216, 174, 98, 0.18)',
  rustTint: 'rgba(224, 138, 107, 0.16)',
  scrim: 'rgba(6, 15, 32, 0.72)',
} as const;

/** Backgrounds with a gradient. The plain colour shows where gradients are not supported. */
export const Surface = {
  /** The screen itself. */
  room: {
    backgroundColor: Closet.navy,
    backgroundImage: 'linear-gradient(180deg, #17305A 0%, #11264A 45%, #0C1C38 100%)',
  },
  /** Main buttons and whatever is selected. Text on it is `ink`. */
  brass: {
    backgroundColor: '#DDB468',
    backgroundImage: 'linear-gradient(180deg, #F4DDA9 0%, #DDB468 45%, #B4873F 100%)',
  },
  /** Rails, handles and progress. */
  metal: {
    backgroundColor: '#C79A52',
    backgroundImage: 'linear-gradient(180deg, #F1D9A6 0%, #C79A52 40%, #6E4E1E 100%)',
  },
  /** Cards on navy. */
  drawer: {
    backgroundColor: Closet.panel,
    backgroundImage: 'linear-gradient(180deg, #1F3B6D 0%, #17305A 100%)',
  },
  oak: {
    backgroundColor: Closet.oak,
    backgroundImage: 'linear-gradient(90deg, #A87345 0%, #C99661 30%, #B9834F 62%, #A06C3F 100%)',
  },
  /** Light falling into a compartment from above. */
  light: {
    backgroundImage: 'linear-gradient(180deg, rgba(255, 227, 176, 0.55) 0%, rgba(255, 227, 176, 0) 100%)',
  },
} as const;

export const Shadow = {
  small: { boxShadow: '0px 8px 20px rgba(5, 13, 31, 0.28)' },
  large: { boxShadow: '0px 16px 40px rgba(5, 13, 31, 0.45)' },
} as const;

/** Fredoka for titles, Nunito for reading text. */
export const Typeface = {
  displayLight: 'Fredoka_300Light',
  display: 'Fredoka_400Regular',
  displayMedium: 'Fredoka_400Regular',
  body: 'Nunito_500Medium',
  bodySemi: 'Nunito_600SemiBold',
  bodyStrong: 'Nunito_700Bold',
} as const;

/** The text sizes from the design. Add a colour. */
export const Type = {
  display: { fontFamily: Typeface.displayLight, fontSize: 36, lineHeight: 42 },
  title: { fontFamily: Typeface.display, fontSize: 26, lineHeight: 32 },
  heading: { fontFamily: Typeface.display, fontSize: 19, lineHeight: 25 },
  headingSmall: { fontFamily: Typeface.display, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: Typeface.body, fontSize: 15, lineHeight: 22 },
  label: { fontFamily: Typeface.bodyStrong, fontSize: 15, lineHeight: 20 },
  small: { fontFamily: Typeface.body, fontSize: 13, lineHeight: 18 },
  smallBold: { fontFamily: Typeface.bodyStrong, fontSize: 13, lineHeight: 18 },
  tiny: { fontFamily: Typeface.bodySemi, fontSize: 11, lineHeight: 15 },
} as const;

export const Fonts = Platform.select({
  ios: {
    sans: Typeface.body,
    serif: 'ui-serif',
    rounded: Typeface.display,
    mono: 'ui-monospace',
  },
  default: {
    sans: Typeface.body,
    serif: 'serif',
    rounded: Typeface.display,
    mono: 'monospace',
  },
  web: {
    sans: Typeface.body,
    serif: 'var(--font-serif)',
    rounded: Typeface.display,
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

/** Shared horizontal page gutter for screen-level content. */
export const PageGutter = 24;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
