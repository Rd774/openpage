import { Platform } from 'react-native';

export const LIGHT_COLORS = {
  background: '#F7F4EE',
  surface: '#FFFFFF',
  ink: '#1C1B19',
  secondary: '#6B665E',
  hairline: '#E6E1D6',
  accent: '#2F5D50',
  highlight: '#E8C766',
  activeTint: '#E4ECE8',
  track: '#EDE9DF',
  // Convenience aliases for backward compatibility
  screenBg: '#F7F4EE',
  cardBg: '#FFFFFF',
  primaryText: '#1C1B19',
  secondaryText: '#6B665E',
  tertiaryText: '#6B665E',
  border: '#E6E1D6',
  statusBar: 'dark',
};

export const DARK_COLORS = {
  background: '#121110',
  surface: '#1C1A18',
  ink: '#EAE6DD',
  secondary: '#9A948A',
  hairline: '#2A2724',
  accent: '#7FB5A0',
  highlight: '#C9A64B',
  activeTint: '#1E2D27',
  track: '#221F1C',
  // Convenience aliases for backward compatibility
  screenBg: '#121110',
  cardBg: '#1C1A18',
  primaryText: '#EAE6DD',
  secondaryText: '#9A948A',
  tertiaryText: '#9A948A',
  border: '#2A2724',
  statusBar: 'light',
};

export const SHAPES = {
  coverRadius: 6,
  buttonRadius: 12,
  sheetTopRadius: 20,
  tabBarRadius: 28,
  pillRadius: 14,
};

export const SPACING = {
  sideMargin: 20,
  bottomScrollClearance: 110,
  step4: 4,
  step8: 8,
  step12: 12,
  step16: 16,
  step20: 20,
  step24: 24,
  step32: 32,
  hairline: 1,
};

export const FONTS = {
  serifSemiBold: 'Newsreader_600SemiBold',
  serifRegular: 'Newsreader_400Regular',
  serifItalic: 'Newsreader_400Regular_Italic',
  sansRegular: 'DMSans_400Regular',
  sansMedium: 'DMSans_500Medium',
  sansBold: 'DMSans_700Bold',
};

// Typography scale according to Quiet Paper spec
export const TYPOGRAPHY = {
  screenTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 28, // Spec: 28-32
    fontWeight: '600',
    letterSpacing: 0,
  },
  detailsTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 26,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  sheetTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 24,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  statNumber: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 24, // Spec p.3: 24 with lining numerals
    fontWeight: '600',
    fontVariant: ['lining-nums'],
  },
  bookRowTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  quote: {
    fontFamily: FONTS.serifItalic,
    fontSize: 16,
    fontStyle: 'italic',
    lineHeight: 23,
  },
  body: {
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
    lineHeight: 22,
  },
  meta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    lineHeight: 17,
  },
  sectionLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '500',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
};

// Shadows permitted strictly ONLY on:
// 1. Book covers
// 2. Highlights sheet
// 3. Floating tab bar
export const SHADOWS = {
  cover: Platform.select({
    ios: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 8,
    },
    android: {
      elevation: 4,
    },
    default: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.12,
      shadowRadius: 8,
    },
  }),
  tabBar: Platform.select({
    ios: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
    },
    android: {
      elevation: 6,
    },
    default: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.08,
      shadowRadius: 16,
    },
  }),
  sheet: Platform.select({
    ios: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.1,
      shadowRadius: 16,
    },
    android: {
      elevation: 12,
    },
    default: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: -4 },
      shadowOpacity: 0.1,
      shadowRadius: 16,
    },
  }),
};

// Reader preview themes for settings and reader
export const QUIET_READER_THEMES = {
  sepia: {
    id: 'sepia',
    name: 'Sepia',
    background: '#F7F4EE',
    surface: '#FFFFFF',
    text: '#1C1B19',
    heading: '#1C1B19',
    secondaryText: '#6B665E',
    border: '#E6E1D6',
    overlayBg: '#F7F4EE',
    isDark: false,
  },
  light: {
    id: 'light',
    name: 'Light',
    background: '#FFFFFF',
    surface: '#F7F4EE',
    text: '#1C1B19',
    heading: '#1C1B19',
    secondaryText: '#6B665E',
    border: '#E6E1D6',
    overlayBg: '#FFFFFF',
    isDark: false,
  },
  black: {
    id: 'black',
    name: 'Black',
    background: '#121110',
    surface: '#1C1A18',
    text: '#EAE6DD',
    heading: '#EAE6DD',
    secondaryText: '#9A948A',
    border: '#2A2724',
    overlayBg: '#121110',
    isDark: true,
  },
  night: {
    id: 'night',
    name: 'Night',
    background: '#1C1A18',
    surface: '#26231F',
    text: '#EAE6DD',
    heading: '#EAE6DD',
    secondaryText: '#9A948A',
    border: '#2A2724',
    overlayBg: '#1C1A18',
    isDark: true,
  },
};

/**
 * Format date strictly as "8 Nov 2026" (never 08/11/2026).
 */
export function formatQuietDate(dateInput) {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (isNaN(date.getTime())) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = date.getDate();
  const month = months[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}
