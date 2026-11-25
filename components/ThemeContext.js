import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { useColorScheme, Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  LIGHT_COLORS as QUIET_LIGHT_COLORS,
  DARK_COLORS as QUIET_DARK_COLORS,
  QUIET_READER_THEMES,
} from '../constants/theme';

export const ACCENT_COLOR = QUIET_LIGHT_COLORS.accent; // '#2F5D50'
export const ACCENT_TEXT_COLOR = '#FFFFFF';

const THEME_MODE_KEY = '@openpage_theme_mode';

export const DARK_COLORS = QUIET_DARK_COLORS;
export const LIGHT_COLORS = QUIET_LIGHT_COLORS;

// Reader themes mapped for in-book reading view
export const READER_THEMES = {
  sepia: {
    ...QUIET_READER_THEMES.sepia,
    accent: QUIET_LIGHT_COLORS.accent,
  },
  light: {
    ...QUIET_READER_THEMES.light,
    accent: QUIET_LIGHT_COLORS.accent,
  },
  oledDark: {
    ...QUIET_READER_THEMES.black,
    id: 'oledDark',
    accent: QUIET_DARK_COLORS.accent,
  },
  black: {
    ...QUIET_READER_THEMES.black,
    accent: QUIET_DARK_COLORS.accent,
  },
  warmNight: {
    ...QUIET_READER_THEMES.night,
    id: 'warmNight',
    accent: QUIET_DARK_COLORS.accent,
  },
  night: {
    ...QUIET_READER_THEMES.night,
    accent: QUIET_DARK_COLORS.accent,
  },
};

const AppThemeContext = createContext({
  colors: QUIET_LIGHT_COLORS,
  themeMode: 'system',
  setThemeMode: () => {},
  isDark: false,
});

export function AppThemeProvider({ children }) {
  const nativeScheme = useColorScheme();
  const [systemScheme, setSystemScheme] = useState(nativeScheme || Appearance.getColorScheme() || 'light');
  const [themeMode, setThemeModeState] = useState('system');

  useEffect(() => {
    if (nativeScheme) {
      setSystemScheme(nativeScheme);
    }
  }, [nativeScheme]);

  useEffect(() => {
    const subscription = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme || 'light');
    });
    return () => subscription?.remove?.();
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(THEME_MODE_KEY)
      .then((saved) => {
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setThemeModeState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setThemeMode = useCallback(async (mode) => {
    setThemeModeState(mode);
    try {
      await AsyncStorage.setItem(THEME_MODE_KEY, mode);
    } catch {}
  }, []);

  const isDark =
    themeMode === 'dark'
      ? true
      : themeMode === 'light'
      ? false
      : systemScheme === 'dark';

  const colors = isDark ? DARK_COLORS : LIGHT_COLORS;

  return (
    <AppThemeContext.Provider value={{ colors, themeMode, setThemeMode, isDark }}>
      {children}
    </AppThemeContext.Provider>
  );
}

export const useAppTheme = () => useContext(AppThemeContext);

const ReaderThemeContext = createContext(READER_THEMES.sepia);

export const ThemeProvider = ({ themeKey = 'sepia', children }) => {
  const activeTheme = READER_THEMES[themeKey] || READER_THEMES.sepia;
  return (
    <ReaderThemeContext.Provider value={activeTheme}>
      {children}
    </ReaderThemeContext.Provider>
  );
};

export const useTheme = () => useContext(ReaderThemeContext);
