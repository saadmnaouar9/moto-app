export type ThemeMode = 'light' | 'dark';

export interface Palette {
  bg: string;
  surface: string;
  surfaceRaised: string;
  surfaceSunken: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  /** Brand fill (buttons, indicators). Use with `onAccent` text. */
  accent: string;
  /** Orange used as foreground (text, small icons, focus rings): darker in light mode for contrast. */
  accentText: string;
  accentPressed: string;
  accentSoft: string;
  onAccent: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  overlay: string;
  shadow: string;
  /** Categorical chart colors, ordered, validated to be distinguishable on both themes. */
  chart: readonly string[];
}

export const palettes: Record<ThemeMode, Palette> = {
  dark: {
    bg: '#0A0A0B',
    surface: '#131315',
    surfaceRaised: '#1B1B1E',
    surfaceSunken: '#0F0F11',
    border: '#26262A',
    borderStrong: '#36363B',
    text: '#F4F4F5',
    textSecondary: '#A4A4AC',
    textTertiary: '#868690',
    accent: '#FF6B35',
    accentText: '#FF6B35',
    accentPressed: '#E85A24',
    accentSoft: 'rgba(255,107,53,0.14)',
    onAccent: '#1A0B03',
    success: '#3DD68C',
    successSoft: 'rgba(61,214,140,0.14)',
    warning: '#F5B73B',
    warningSoft: 'rgba(245,183,59,0.14)',
    danger: '#F2645E',
    dangerSoft: 'rgba(242,100,94,0.14)',
    info: '#6AA6FF',
    infoSoft: 'rgba(106,166,255,0.14)',
    overlay: 'rgba(0,0,0,0.6)',
    shadow: '#000000',
    chart: ['#FF6B35', '#6AA6FF', '#3DD68C', '#F5B73B', '#B48CFF', '#5FD3D3', '#8A8A93'],
  },
  light: {
    bg: '#F5F5F6',
    surface: '#FFFFFF',
    surfaceRaised: '#FFFFFF',
    surfaceSunken: '#EEEEF0',
    border: '#E4E4E8',
    borderStrong: '#CFCFD5',
    text: '#111113',
    textSecondary: '#55555E',
    textTertiary: '#6E6E78',
    accent: '#FF6B35',
    accentText: '#C44506',
    accentPressed: '#E85A24',
    accentSoft: 'rgba(196,69,6,0.10)',
    onAccent: '#1A0B03',
    success: '#13854F',
    successSoft: 'rgba(19,133,79,0.10)',
    warning: '#A86A00',
    warningSoft: 'rgba(168,106,0,0.12)',
    danger: '#C93530',
    dangerSoft: 'rgba(201,53,48,0.10)',
    info: '#1F66D1',
    infoSoft: 'rgba(31,102,209,0.10)',
    overlay: 'rgba(10,10,12,0.45)',
    shadow: '#1A1A22',
    chart: ['#E4571F', '#1F66D1', '#13854F', '#A86A00', '#7A4CD6', '#0E8A8A', '#6B6B75'],
  },
};

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 48 } as const;

/** Deliberately restrained radii: cards are 14, controls 12, pills only where semantically a pill. */
export const radius = { xs: 6, sm: 10, md: 12, lg: 14, xl: 20, pill: 999 } as const;

export const fontFamily = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;

export type TextVariant =
  | 'display'
  | 'title'
  | 'heading'
  | 'subheading'
  | 'body'
  | 'bodyStrong'
  | 'caption'
  | 'overline'
  | 'numeric'
  | 'numericLarge';

export const typography: Record<
  TextVariant,
  { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing?: number; textTransform?: 'uppercase' }
> = {
  display: { fontFamily: fontFamily.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.8 },
  title: { fontFamily: fontFamily.bold, fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  heading: { fontFamily: fontFamily.semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  subheading: { fontFamily: fontFamily.semibold, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: fontFamily.regular, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: fontFamily.medium, fontSize: 15, lineHeight: 22 },
  caption: { fontFamily: fontFamily.regular, fontSize: 13, lineHeight: 18 },
  overline: { fontFamily: fontFamily.semibold, fontSize: 11, lineHeight: 14, letterSpacing: 0.9, textTransform: 'uppercase' },
  numeric: { fontFamily: fontFamily.semibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  numericLarge: { fontFamily: fontFamily.bold, fontSize: 40, lineHeight: 46, letterSpacing: -1.2 },
};

export const motion = {
  fast: 140,
  base: 220,
  slow: 360,
  theme: 320,
} as const;

/** Relative luminance & contrast helpers, used by tests to guard accessibility of the palette. */
export function contrastRatio(a: string, b: string): number {
  const lum = (hex: string) => {
    const h = hex.replace('#', '');
    const [r, g, bl] = [0, 2, 4].map((i) => {
      const c = parseInt(h.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
