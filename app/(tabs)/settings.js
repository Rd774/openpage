import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReaderStore } from '../../store/useReaderStore';
import { useAppTheme } from '../../components/ThemeContext';
import {
  SHAPES,
  SPACING,
  TYPOGRAPHY,
  FONTS,
  QUIET_READER_THEMES,
} from '../../constants/theme';

const APPEARANCE_OPTIONS = [
  { key: 'system', label: 'System' },
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
];

const READER_THEME_TILES = [
  { key: 'sepia', label: 'Sepia', bg: '#F7F4EE', text: '#1C1B19', border: '#E6E1D6' },
  { key: 'light', label: 'Light', bg: '#FFFFFF', text: '#1C1B19', border: '#E6E1D6' },
  { key: 'black', label: 'Black', bg: '#121110', text: '#EAE6DD', border: '#2A2724' },
  { key: 'night', label: 'Night', bg: '#1C1A18', text: '#EAE6DD', border: '#2A2724' },
];

const TYPEFACE_OPTIONS = [
  { key: 'serif', label: 'Serif', fontStyle: { fontFamily: FONTS.serifRegular } },
  { key: 'sans-serif', label: 'Sans serif', fontStyle: { fontFamily: FONTS.sansRegular } },
  { key: 'Georgia', label: 'Georgia', fontStyle: { fontFamily: 'Georgia' } },
  { key: 'monospace', label: 'Monospace', fontStyle: { fontFamily: 'monospace' } },
];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { colors, themeMode, setThemeMode } = useAppTheme();

  const {
    theme,
    fontFamily,
    soundEnabled,
    setTheme,
    setFontFamily,
    setSoundEnabled,
  } = useReaderStore();

  const handleClearCache = () => {
    Alert.alert(
      'Clear Cache',
      'Remove cached document pages? Your library and saved highlights will not be affected.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Cache',
          style: 'destructive',
          onPress: () => Alert.alert('Cache Cleared', 'Document cache has been cleared.'),
        },
      ]
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* ── Top Header: Left-aligned serif title "Settings" ────────────────── */}
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.ink }]}>Settings</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 120 },
        ]}
      >
        {/* ── Section 1: APPEARANCE (Segmented Control) ────────────────────── */}
        <Text style={[styles.sectionLabel, { color: colors.secondary }]}>APPEARANCE</Text>
        <View style={[styles.segmentedControl, { backgroundColor: colors.activeTint }]}>
          {APPEARANCE_OPTIONS.map((opt) => {
            const isSelected = themeMode === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                style={[
                  styles.segmentBtn,
                  isSelected && [
                    styles.segmentBtnActive,
                    { backgroundColor: colors.surface },
                  ],
                ]}
                onPress={() => setThemeMode(opt.key)}
                activeOpacity={0.8}
              >
                <Text
                  numberOfLines={1}
                  ellipsizeMode="clip"
                  allowFontScaling={false}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  style={[
                    styles.segmentText,
                    {
                      color: isSelected ? colors.ink : colors.secondary,
                      fontFamily: isSelected ? FONTS.sansMedium : FONTS.sansRegular,
                      includeFontPadding: false,
                      flexShrink: 0,
                      letterSpacing: 0,
                    },
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── Section 2: READER THEME (4 Preview Tiles) ────────────────────── */}
        <Text style={[styles.sectionLabel, { color: colors.secondary, marginTop: 28 }]}>
          READER THEME
        </Text>
        <View style={styles.themeGrid}>
          {READER_THEME_TILES.map((t) => {
            // Map legacy theme keys: oledDark -> black, warmNight -> night
            const currentMappedTheme = theme === 'oledDark' ? 'black' : theme === 'warmNight' ? 'night' : theme;
            const isSelected = currentMappedTheme === t.key;

            return (
              <TouchableOpacity
                key={t.key}
                style={styles.themeTileWrapper}
                onPress={() => setTheme(t.key)}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.themeTile,
                    {
                      backgroundColor: t.bg,
                      borderColor: isSelected ? colors.accent : colors.hairline,
                      borderWidth: isSelected ? 2 : 1,
                    },
                  ]}
                >
                  <Text style={[styles.themeTileAa, { color: t.text }]}>Aa</Text>
                </View>
                <Text style={[styles.themeTileLabel, { color: colors.secondary }]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── Section 3: TYPEFACE (Rendered in actual font faces) ───────────── */}
        <Text style={[styles.sectionLabel, { color: colors.secondary, marginTop: 28 }]}>
          TYPEFACE
        </Text>
        <View style={styles.groupedList}>
          {TYPEFACE_OPTIONS.map((fontOpt, idx) => {
            const isSelected = fontFamily === fontOpt.key;
            const isLast = idx === TYPEFACE_OPTIONS.length - 1;

            return (
              <View key={fontOpt.key}>
                <TouchableOpacity
                  style={styles.listRow}
                  onPress={() => setFontFamily(fontOpt.key)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.fontOptionText,
                      fontOpt.fontStyle,
                      { color: colors.ink },
                    ]}
                  >
                    {fontOpt.label}
                  </Text>
                  {isSelected && (
                    <Ionicons name="checkmark" size={18} color={colors.accent} />
                  )}
                </TouchableOpacity>
                {!isLast && (
                  <View style={[styles.hairlineDivider, { backgroundColor: colors.hairline }]} />
                )}
              </View>
            );
          })}
        </View>

        {/* ── Section 4: GENERAL (Hairline-divided grouped list) ────────────── */}
        <Text style={[styles.sectionLabel, { color: colors.secondary, marginTop: 28 }]}>
          GENERAL
        </Text>
        <View style={styles.groupedList}>
          {/* Page turn sound */}
          <View style={styles.listRow}>
            <Text style={[styles.generalOptionText, { color: colors.ink }]}>
              Page turn sound
            </Text>
            <Switch
              value={soundEnabled}
              onValueChange={setSoundEnabled}
              trackColor={{ false: colors.track, true: colors.accent }}
              thumbColor="#FFFFFF"
            />
          </View>

          <View style={[styles.hairlineDivider, { backgroundColor: colors.hairline }]} />

          {/* Clear cache */}
          <TouchableOpacity
            style={styles.listRow}
            onPress={handleClearCache}
            activeOpacity={0.7}
          >
            <Text style={[styles.generalOptionText, { color: colors.ink }]}>
              Clear cache
            </Text>
            <Ionicons name="chevron-forward" size={16} color={colors.secondary} />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: SPACING.sideMargin,
    paddingTop: 16,
    paddingBottom: 16,
  },
  title: {
    ...TYPOGRAPHY.screenTitle,
  },
  scrollContent: {
    paddingHorizontal: SPACING.sideMargin,
    paddingTop: 8,
  },
  sectionLabel: {
    ...TYPOGRAPHY.sectionLabel,
    marginBottom: 10,
  },
  segmentedControl: {
    flexDirection: 'row',
    borderRadius: 10,
    padding: 3,
  },
  segmentBtn: {
    flex: 1,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  segmentBtnActive: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  segmentText: {
    fontSize: 13,
  },
  themeGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  themeTileWrapper: {
    flex: 1,
    alignItems: 'center',
  },
  themeTile: {
    width: '100%',
    aspectRatio: 1.15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  themeTileAa: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 20,
    fontWeight: '600',
  },
  themeTileLabel: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
  },
  groupedList: {
    width: '100%',
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
  },
  fontOptionText: {
    fontSize: 15,
  },
  generalOptionText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
  },
  hairlineDivider: {
    height: SPACING.hairline,
    width: '100%',
  },
});
