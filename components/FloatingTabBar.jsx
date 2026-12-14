import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Pressable,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withSequence,
  interpolate,
} from 'react-native-reanimated';
import { useNavigation, useRouter, useSegments, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from './ThemeContext';
import { useReaderStore } from '../store/useReaderStore';
import { pickAndImportBook } from '../services/fileImporter';
import { addQuickNote } from '../services/quickNoteStorage';
import { SHAPES, SHADOWS, FONTS } from '../constants/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const BAR_HEIGHT = 64;
const PLUS_HEADROOM = 32;
const OUTER_RADIUS = 28;
const PLUS_SIZE = 56;
const PLUS_RADIUS = PLUS_SIZE / 2;
const PLUS_CENTER_Y = -2;
const BASE_BOWL_RADIUS = 34;
const BASE_SHOULDER_RADIUS = 16;
const RING_THICKNESS = 56;
const CENTER_SPACER_WIDTH = 84;
const INDICATOR_WIDTH = 22;

const LEFT_TABS = [
  { name: 'library', label: 'Library', icon: 'book-outline', activeIcon: 'book' },
  { name: 'highlights', label: 'Highlights', icon: 'bookmark-outline', activeIcon: 'bookmark' },
];

const RIGHT_TABS = [
  { name: 'metrics', label: 'Metrics', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
  { name: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' },
];

const ORDERED_TABS = [...LEFT_TABS, ...RIGHT_TABS];

/**
 * Pure React Native sculpted pill + C1-tangent U-notch shape.
 * Supports concentric parallel offset (`delta`) for both hairline contour (`delta = 1`)
 * and ambient drop shadows (`delta = 2`, `delta = 4`).
 */
function NotchedBarLayer({ width, delta = 0, fillColor }) {
  if (!width || width <= 160) return null;

  const bowlR = BASE_BOWL_RADIUS - delta;
  const shoulderR = BASE_SHOULDER_RADIUS + delta;
  const dy = BASE_SHOULDER_RADIUS - PLUS_CENTER_Y; // 18
  const sumR = bowlR + shoulderR; // constant 50
  const dxShoulder = Math.sqrt(Math.max(1, sumR * sumR - dy * dy));

  const ratio = bowlR / sumR;
  const dxTan = ratio * dxShoulder;
  const yTan = PLUS_CENTER_Y + ratio * dy;

  const wingWidth = width / 2 - dxShoulder + shoulderR + 2 * delta;
  const outerCornerR = OUTER_RADIUS + delta;
  const clipHalfW = dxTan + 0.8;
  const clipWidth = clipHalfW * 2;
  const clipHeight = BAR_HEIGHT + delta - yTan;

  const ringOuterR = bowlR + RING_THICKNESS;
  const ringDiameter = ringOuterR * 2;
  const ringTop = PLUS_CENTER_Y - yTan - ringOuterR;
  const ringLeft = clipHalfW - ringOuterR;

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height: BAR_HEIGHT,
      }}
    >
      {/* Left wing */}
      <View
        style={{
          position: 'absolute',
          left: -delta,
          top: -delta,
          width: wingWidth,
          height: BAR_HEIGHT + delta * 2,
          backgroundColor: fillColor,
          borderTopLeftRadius: outerCornerR,
          borderBottomLeftRadius: outerCornerR,
          borderTopRightRadius: shoulderR,
        }}
      />

      {/* Right wing */}
      <View
        style={{
          position: 'absolute',
          right: -delta,
          top: -delta,
          width: wingWidth,
          height: BAR_HEIGHT + delta * 2,
          backgroundColor: fillColor,
          borderTopRightRadius: outerCornerR,
          borderBottomRightRadius: outerCornerR,
          borderTopLeftRadius: shoulderR,
        }}
      />

      {/* Concave U-bowl center cradle */}
      <View
        style={{
          position: 'absolute',
          left: width / 2 - clipHalfW,
          top: yTan,
          width: clipWidth,
          height: clipHeight,
          overflow: 'hidden',
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: ringLeft,
            top: ringTop,
            width: ringDiameter,
            height: ringDiameter,
            borderRadius: ringOuterR,
            borderWidth: RING_THICKNESS,
            borderColor: fillColor,
            backgroundColor: 'transparent',
          }}
        />
      </View>
    </View>
  );
}

/**
 * Single animated tab button applying the 0.92 -> 1.05 -> 1.0 tactile spring bounce.
 */
function AnimatedTabButton({ tab, isFocused, colors, onPressTab }) {
  const iconScale = useSharedValue(1);
  const wasFocused = useRef(isFocused);
  const pressedRecentlyRef = useRef(false);

  const playBounce = useCallback(() => {
    iconScale.value = withSequence(
      withTiming(0.92, { duration: 60 }),
      withSpring(1.05, { damping: 11, stiffness: 320, mass: 0.7 }),
      withSpring(1, { damping: 14, stiffness: 240, mass: 0.7 })
    );
  }, [iconScale]);

  useEffect(() => {
    if (isFocused && !wasFocused.current) {
      if (pressedRecentlyRef.current) {
        pressedRecentlyRef.current = false;
      } else {
        playBounce();
      }
    }
    wasFocused.current = isFocused;
  }, [isFocused, playBounce]);

  const handlePress = () => {
    pressedRecentlyRef.current = true;
    playBounce();
    onPressTab(tab.name);
  };

  const animIconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: iconScale.value }],
  }));

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={handlePress}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      accessibilityLabel={tab.label}
      style={styles.tabSlot}
    >
      <Animated.View style={[styles.tabIconWrap, animIconStyle]}>
        <Ionicons
          name={isFocused ? tab.activeIcon : tab.icon}
          size={22}
          color={isFocused ? colors.accent : colors.secondary}
        />
      </Animated.View>
    </TouchableOpacity>
  );
}

/**
 * Computes the horizontal center of a tab slot inside a bar of width `barW`.
 */
function getTabCenterX(tabIndex, barW) {
  if (!barW || tabIndex < 0) return 0;
  const wingWidth = Math.max(0, (barW - CENTER_SPACER_WIDTH) / 2);
  const slotWidth = wingWidth / 2;
  if (tabIndex === 0) return slotWidth * 0.5;
  if (tabIndex === 1) return slotWidth * 1.5;
  if (tabIndex === 2) return wingWidth + CENTER_SPACER_WIDTH + slotWidth * 0.5;
  return wingWidth + CENTER_SPACER_WIDTH + slotWidth * 1.5;
}

/**
 * Quiet Paper Floating Curved-Notch Bottom Tab Bar
 * Slots (L -> R): Library | Highlights | [+] Center Action | Metrics | Settings
 */
export default function FloatingTabBar(props) {
  const hookNavigation = useNavigation();
  const router = useRouter();
  const segments = useSegments();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();

  const { addToLibrary, recordNoteCreated, bumpAnnotationsVersion } = useReaderStore();

  const navigation = props?.navigation || hookNavigation;
  const state = props?.state || { routes: [], index: 0 };

  const [barWidth, setBarWidth] = useState(Math.max(240, SCREEN_WIDTH - 32));
  const [menuOpen, setMenuOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Quick Note Modal state
  const [quickNoteVisible, setQuickNoteVisible] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const toastTimerRef = useRef(null);

  // Reanimated shared values
  const menuProgress = useSharedValue(0);
  const plusBtnScale = useSharedValue(1);
  const indicatorX = useSharedValue(getTabCenterX(0, barWidth) - INDICATOR_WIDTH / 2);
  const indicatorOpacity = useSharedValue(1);

  const activeRouteName = state.routes?.[state.index]?.name || 'library';
  const resolvedActiveName = activeRouteName === 'index' ? 'library' : activeRouteName;
  const activeTabIndex = Math.max(
    0,
    ORDERED_TABS.findIndex((t) => t.name === resolvedActiveName)
  );

  // Slide + fade active underline indicator whenever focused tab or measured barWidth updates
  useEffect(() => {
    const targetLeft = getTabCenterX(activeTabIndex, barWidth) - INDICATOR_WIDTH / 2;
    indicatorX.value = withSpring(targetLeft, {
      damping: 18,
      stiffness: 210,
      mass: 0.72,
    });
    indicatorOpacity.value = withSequence(
      withTiming(0.55, { duration: 70 }),
      withSpring(1, { damping: 16, stiffness: 200 })
    );
  }, [activeTabIndex, barWidth, indicatorX, indicatorOpacity]);

  useEffect(() => {
    menuProgress.value = withSpring(menuOpen ? 1 : 0, {
      damping: 16,
      stiffness: 230,
      mass: 0.85,
    });
  }, [menuOpen, menuProgress]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg, duration = 2200) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    if (duration > 0) {
      toastTimerRef.current = setTimeout(() => {
        setToastMessage('');
      }, duration);
    }
  }, []);

  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
    opacity: indicatorOpacity.value,
  }));

  const plusRotateStyle = useAnimatedStyle(() => {
    const deg = interpolate(menuProgress.value, [0, 1], [0, 45]);
    return {
      transform: [{ rotate: `${deg}deg` }, { scale: plusBtnScale.value }],
    };
  });

  const popupStyle = useAnimatedStyle(() => ({
    opacity: menuProgress.value,
    transform: [
      { translateY: interpolate(menuProgress.value, [0, 1], [18, 0]) },
      { scale: interpolate(menuProgress.value, [0, 1], [0.88, 1]) },
    ],
  }));

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: menuProgress.value,
  }));

  // Extra safety guard: never show inside active Reader screens
  const isInsideReader =
    (Array.isArray(segments) && segments.includes('reader')) ||
    (typeof pathname === 'string' && pathname.startsWith('/reader'));
  if (isInsideReader) {
    return null;
  }

  const bottomOffset = Math.max(insets.bottom, 16) + 12;
  const plusTopFromBarBottom = BAR_HEIGHT - PLUS_CENTER_Y + PLUS_RADIUS;
  const popupBottom = bottomOffset + plusTopFromBarBottom + 20;
  const plusIconColor = isDark ? '#121110' : '#FFFFFF';
  const buttonBorderColor = colors.background;

  const handleTabPress = (tabName) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (menuOpen) setMenuOpen(false);

    if (resolvedActiveName === tabName) return;

    const routeObj = (state.routes || []).find((r) => r.name === tabName);
    let prevented = false;
    try {
      if (navigation?.emit && routeObj?.key) {
        const event = navigation.emit({
          type: 'tabPress',
          target: routeObj.key,
          canPreventDefault: true,
        });
        prevented = Boolean(event?.defaultPrevented);
      }
    } catch {
      // ignore emit failure
    }

    if (prevented) return;

    try {
      router.navigate(`/(tabs)/${tabName}`);
    } catch (navErr) {
      console.warn('[FloatingTabBar] Navigation error:', navErr?.message || navErr);
    }
  };

  const handleTogglePlusMenu = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    plusBtnScale.value = withSequence(
      withTiming(0.92, { duration: 60 }),
      withSpring(1.06, { damping: 12, stiffness: 300 }),
      withSpring(1, { damping: 14, stiffness: 240 })
    );
    setMenuOpen((prev) => !prev);
  };

  const handleImportDocument = async () => {
    setMenuOpen(false);
    if (importing) return;

    setImporting(true);
    showToast('Opening document picker...', 0);

    try {
      const book = await pickAndImportBook((status) => showToast(status, 0));
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToastMessage('');

      if (book) {
        addToLibrary(book);
        Alert.alert(
          'Document Imported',
          `"${book.title}" has been saved to your local library.`,
          [
            { text: 'Later', style: 'cancel' },
            { text: 'Read Now', onPress: () => router.push(`/reader/${book.id}`) },
          ]
        );
      }
    } catch (err) {
      setToastMessage('');
      Alert.alert('Import Failed', err?.message || 'Could not import the selected file.');
    } finally {
      setImporting(false);
    }
  };

  const handleOpenQuickNoteModal = () => {
    setMenuOpen(false);
    setNoteTitle('');
    setNoteBody('');
    setQuickNoteVisible(true);
  };

  const handleSaveQuickNote = async () => {
    if (savingNote) return;
    if (!noteTitle.trim() && !noteBody.trim()) {
      Alert.alert('Empty Note', 'Please enter a title or note before saving.');
      return;
    }

    setSavingNote(true);
    try {
      await addQuickNote({
        title: noteTitle,
        body: noteBody,
      });
      recordNoteCreated?.();
      bumpAnnotationsVersion?.();
      setQuickNoteVisible(false);
      setNoteTitle('');
      setNoteBody('');
      showToast('Quick note saved', 2200);
    } catch (err) {
      Alert.alert('Save Error', err?.message || 'Could not save quick note.');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Subtle tap-to-dismiss backdrop while center menu is open */}
      {menuOpen && (
        <Pressable
          style={[StyleSheet.absoluteFill, styles.backdropHitbox]}
          onPress={() => setMenuOpen(false)}
        >
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              backdropStyle,
              { backgroundColor: isDark ? 'rgba(0,0,0,0.45)' : 'rgba(28,27,25,0.16)' },
            ]}
          />
        </Pressable>
      )}

      {/* Status Toast Pill */}
      {!!toastMessage && (
        <View
          style={[
            styles.toastPill,
            SHADOWS.tabBar,
            {
              bottom: popupBottom + (menuOpen ? 64 : 0),
              backgroundColor: colors.surface,
              borderColor: colors.hairline,
            },
          ]}
        >
          {importing && <ActivityIndicator size="small" color={colors.accent} />}
          <Text style={[styles.toastText, { color: colors.ink }]} numberOfLines={1}>
            {toastMessage}
          </Text>
        </View>
      )}

      {/* Compact Two-Option Action Pill Bar above Center + */}
      <Animated.View
        pointerEvents={menuOpen ? 'auto' : 'none'}
        style={[
          styles.popupWrapper,
          { bottom: popupBottom },
          popupStyle,
        ]}
      >
        <View
          style={[
            styles.popupPill,
            SHADOWS.tabBar,
            {
              backgroundColor: colors.surface,
              borderColor: colors.hairline,
            },
          ]}
        >
          <Pressable
            style={({ pressed }) => [
              styles.popupOptionBtn,
              pressed && { opacity: 0.65 },
            ]}
            onPress={handleImportDocument}
            disabled={importing}
          >
            <Ionicons name="document-attach-outline" size={18} color={colors.accent} />
            <Text
              numberOfLines={1}
              ellipsizeMode="clip"
              allowFontScaling={false}
              style={[
                styles.popupOptionText,
                {
                  color: colors.ink,
                  includeFontPadding: false,
                  flexShrink: 0,
                  letterSpacing: 0,
                },
              ]}
            >
              Import Document
            </Text>
          </Pressable>

          <View style={[styles.popupDivider, { backgroundColor: colors.hairline }]} />

          <Pressable
            style={({ pressed }) => [
              styles.popupOptionBtn,
              pressed && { opacity: 0.65 },
            ]}
            onPress={handleOpenQuickNoteModal}
          >
            <Ionicons name="create-outline" size={18} color={colors.accent} />
            <Text
              numberOfLines={1}
              ellipsizeMode="clip"
              allowFontScaling={false}
              style={[
                styles.popupOptionText,
                {
                  color: colors.ink,
                  includeFontPadding: false,
                  flexShrink: 0,
                  letterSpacing: 0,
                },
              ]}
            >
              Quick Note
            </Text>
          </Pressable>
        </View>
      </Animated.View>

      {/* Main Floating Curved-Notch Tab Bar */}
      <View
        style={[styles.barOuterWrapper, { bottom: bottomOffset }]}
        pointerEvents="box-none"
      >
        <View
          style={styles.barFrame}
          onLayout={(e) => {
            const measuredW = Math.round(e.nativeEvent.layout.width);
            if (measuredW > 0 && Math.abs(measuredW - barWidth) > 1) {
              setBarWidth(measuredW);
            }
          }}
          pointerEvents="box-none"
        >
          {/* Lower bar surface region shifted down by PLUS_HEADROOM so upper half of + receives full Android hit testing */}
          <View
            style={[styles.barBodyRegion, Platform.OS === 'ios' && SHADOWS.tabBar]}
            pointerEvents="box-none"
          >
            {/* Ambient Curved Drop Shadows (Android-safe unified alpha buffer) */}
            <View
              pointerEvents="none"
              renderToHardwareTextureAndroid
              needsOffscreenAlphaCompositing
              style={[
                StyleSheet.absoluteFill,
                { opacity: isDark ? 0.28 : 0.06, transform: [{ translateY: 5 }] },
              ]}
            >
              <NotchedBarLayer width={barWidth} delta={3} fillColor="#000000" />
            </View>
            <View
              pointerEvents="none"
              renderToHardwareTextureAndroid
              needsOffscreenAlphaCompositing
              style={[
                StyleSheet.absoluteFill,
                { opacity: isDark ? 0.16 : 0.04, transform: [{ translateY: 2 }] },
              ]}
            >
              <NotchedBarLayer width={barWidth} delta={1.5} fillColor="#000000" />
            </View>

            {/* Outer 1px Hairline Border along Pill & Curved U-Notch */}
            <NotchedBarLayer width={barWidth} delta={1} fillColor={colors.hairline} />

            {/* Main Opaque Quiet Paper Surface Fill */}
            <NotchedBarLayer width={barWidth} delta={0} fillColor={colors.surface} />

            {/* Sliding Active Indicator Bar */}
            <Animated.View
              pointerEvents="none"
              style={[
                styles.activeIndicatorBar,
                { backgroundColor: colors.accent },
                indicatorStyle,
              ]}
            />

            {/* Interactive Tab Row (Left Wing | Center Spacer | Right Wing) */}
            <View style={styles.tabsRow} pointerEvents="box-none">
              <View style={styles.wingSlots}>
                {LEFT_TABS.map((tab) => (
                  <AnimatedTabButton
                    key={tab.name}
                    tab={tab}
                    isFocused={resolvedActiveName === tab.name}
                    colors={colors}
                    onPressTab={handleTabPress}
                  />
                ))}
              </View>

              <View style={styles.centerSpacer} pointerEvents="none" />

              <View style={styles.wingSlots}>
                {RIGHT_TABS.map((tab) => (
                  <AnimatedTabButton
                    key={tab.name}
                    tab={tab}
                    isFocused={resolvedActiveName === tab.name}
                    colors={colors}
                    onPressTab={handleTabPress}
                  />
                ))}
              </View>
            </View>
          </View>

          {/* Center Raised Circular + Button inside the U-Notch */}
          <TouchableOpacity
            onPress={handleTogglePlusMenu}
            activeOpacity={0.85}
            disabled={importing}
            accessibilityRole="button"
            accessibilityLabel={menuOpen ? 'Close action menu' : 'Open quick actions'}
            style={[
              styles.plusButton,
              {
                left: barWidth / 2 - PLUS_RADIUS,
                top: PLUS_HEADROOM + PLUS_CENTER_Y - PLUS_RADIUS,
                backgroundColor: colors.accent,
                borderColor: buttonBorderColor,
              },
            ]}
          >
            {importing ? (
              <ActivityIndicator size="small" color={plusIconColor} />
            ) : (
              <Animated.View style={plusRotateStyle}>
                <Ionicons name="add" size={28} color={plusIconColor} />
              </Animated.View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Quick Note Creation Modal */}
      <Modal
        visible={quickNoteVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setQuickNoteVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setQuickNoteVisible(false)}
          />
          <View
            style={[
              styles.noteCard,
              SHADOWS.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.hairline,
                paddingBottom: Math.max(insets.bottom, 16) + 20,
              },
            ]}
          >
            <View style={[styles.noteCardHandle, { backgroundColor: colors.hairline }]} />

            <Text style={[styles.noteModalHeading, { color: colors.ink }]}>
              New Quick Note
            </Text>

            <Text style={[styles.fieldLabel, { color: colors.secondary }]}>TITLE</Text>
            <TextInput
              style={[
                styles.titleInput,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.hairline,
                  color: colors.ink,
                },
              ]}
              placeholder="Title (optional — defaults to first line)"
              placeholderTextColor={colors.secondary}
              value={noteTitle}
              onChangeText={setNoteTitle}
              maxLength={120}
              returnKeyType="next"
            />

            <Text style={[styles.fieldLabel, { color: colors.secondary, marginTop: 12 }]}>
              NOTE BODY
            </Text>
            <TextInput
              style={[
                styles.bodyInput,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.hairline,
                  color: colors.ink,
                },
              ]}
              placeholder="Capture a thought, summary, or reflection..."
              placeholderTextColor={colors.secondary}
              multiline
              textAlignVertical="top"
              value={noteBody}
              onChangeText={setNoteBody}
              autoFocus
            />

            <View style={styles.noteActionsRow}>
              <TouchableOpacity
                style={styles.cancelBtnRed}
                onPress={() => {
                  setQuickNoteVisible(false);
                  setNoteTitle('');
                  setNoteBody('');
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelBtnRedText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.accent }]}
                onPress={handleSaveQuickNote}
                disabled={savingNote}
                activeOpacity={0.85}
              >
                {savingNote ? (
                  <ActivityIndicator size="small" color={plusIconColor} />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={18} color={plusIconColor} />
                    <Text style={[styles.saveBtnText, { color: plusIconColor }]}>
                      Save
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  backdropHitbox: {
    zIndex: 98,
  },
  popupWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 101,
  },
  popupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    maxWidth: '92%',
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  popupOptionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    flexShrink: 0,
  },
  popupOptionText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13.5,
    fontWeight: '600',
    includeFontPadding: false,
    flexShrink: 0,
    letterSpacing: 0,
  },
  popupDivider: {
    width: 1,
    height: 22,
    flexShrink: 0,
  },
  toastPill: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    zIndex: 103,
  },
  toastText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '500',
  },
  barOuterWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    marginHorizontal: 16,
    zIndex: 100,
  },
  barFrame: {
    width: '100%',
    height: BAR_HEIGHT + PLUS_HEADROOM,
    position: 'relative',
  },
  barBodyRegion: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: PLUS_HEADROOM,
    height: BAR_HEIGHT,
  },
  activeIndicatorBar: {
    position: 'absolute',
    bottom: 10,
    left: 0,
    width: INDICATOR_WIDTH,
    height: 3,
    borderRadius: 1.5,
    zIndex: 5,
  },
  tabsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: BAR_HEIGHT,
    zIndex: 4,
  },
  wingSlots: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: '100%',
  },
  centerSpacer: {
    width: CENTER_SPACER_WIDTH,
    height: '100%',
  },
  tabSlot: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 6,
  },
  tabIconWrap: {
    width: 36,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusButton: {
    position: 'absolute',
    width: PLUS_SIZE,
    height: PLUS_SIZE,
    borderRadius: PLUS_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    zIndex: 102,
    elevation: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  noteCard: {
    borderTopLeftRadius: SHAPES.sheetTopRadius,
    borderTopRightRadius: SHAPES.sheetTopRadius,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  noteCardHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  noteModalHeading: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 14,
  },
  fieldLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  titleInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: FONTS.serifSemiBold,
    fontSize: 16,
  },
  bodyInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
    lineHeight: 22,
    minHeight: 115,
    marginBottom: 18,
  },
  noteActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  cancelBtnRed: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnRedText: {
    color: '#FFFFFF',
    fontFamily: FONTS.sansMedium,
    fontWeight: '600',
    fontSize: 15,
  },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 6,
  },
  saveBtnText: {
    fontFamily: FONTS.sansMedium,
    fontWeight: '700',
    fontSize: 15,
  },
});
