import React, { useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  Dimensions,
  TouchableOpacity,
  Pressable,
} from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  interpolate,
  Extrapolation,
  runOnJS,
} from 'react-native-reanimated';
import {
  GestureHandlerRootView,
  Gesture,
  GestureDetector,
} from 'react-native-gesture-handler';
import { Canvas, Path, LinearGradient, vec, Group, Shadow } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { useTheme } from './ThemeContext';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

/**
 * 3D Page Curl & Flip Reader Component
 * Renders physical book pages with Skia curl shadows, dynamic drop-caps, and Reanimated gesture physics.
 */
export default function PageFlipReader({
  pages = [],
  currentPageIndex = 0,
  onPageChange = () => {},
  onToggleOverlay = () => {},
  fontSize = 18,
  fontFamily = 'serif',
  lineHeight = 1.6,
  marginWidth = 20,
  soundEnabled = true,
  bookmarks = [],
  highlights = [],
}) {
  const activeTheme = useTheme();

  // Reanimated gesture progress (0 = neutral, 1 = turning next page, -1 = turning previous page)
  const dragX = useSharedValue(0);
  const isDragging = useSharedValue(false);

  const safePageIndex = Math.min(Math.max(0, currentPageIndex), pages.length - 1);
  const currentPage = pages[safePageIndex] || {
    pageIndex: 0,
    chapterTitle: 'Chapter 1',
    text: 'Loading book content...',
    isChapterStart: true,
    totalPages: 1,
  };
  const nextPage = pages[safePageIndex + 1] || null;
  const prevPage = pages[safePageIndex - 1] || null;

  const isBookmarked = bookmarks.some((bm) => bm.pageIndex === safePageIndex);

  const triggerHaptic = () => {
    if (soundEnabled) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
  };

  const handleNextPage = () => {
    if (safePageIndex < pages.length - 1) {
      triggerHaptic();
      onPageChange(safePageIndex + 1);
    }
  };

  const handlePrevPage = () => {
    if (safePageIndex > 0) {
      triggerHaptic();
      onPageChange(safePageIndex - 1);
    }
  };

  // Pan gesture for 3D page drag
  const panGesture = Gesture.Pan()
    .onStart(() => {
      'worklet';
      isDragging.value = true;
    })
    .onUpdate((event) => {
      'worklet';
      dragX.value = event.translationX;
    })
    .onEnd((event) => {
      'worklet';
      const velocity = event.velocityX;
      const translation = event.translationX;

      if (translation < -80 || velocity < -500) {
        // Drag left -> Flip Next
        dragX.value = withTiming(-SCREEN_WIDTH, { duration: 250 }, () => {
          dragX.value = 0;
          isDragging.value = false;
          runOnJS(handleNextPage)();
        });
      } else if (translation > 80 || velocity > 500) {
        // Drag right -> Flip Prev
        dragX.value = withTiming(SCREEN_WIDTH, { duration: 250 }, () => {
          dragX.value = 0;
          isDragging.value = false;
          runOnJS(handlePrevPage)();
        });
      } else {
        // Snap back
        dragX.value = withSpring(0, { damping: 20, stiffness: 200 }, () => {
          isDragging.value = false;
        });
      }
    });

  // Animated styles for page rotation & perspective
  const animatedPageStyle = useAnimatedStyle(() => {
    const rotateY = interpolate(
      dragX.value,
      [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
      [-45, 0, 45],
      Extrapolation.CLAMP
    );

    const skewY = interpolate(
      dragX.value,
      [-SCREEN_WIDTH, 0, SCREEN_WIDTH],
      [-4, 0, 4],
      Extrapolation.CLAMP
    );

    return {
      transform: [
        { perspective: 1200 },
        { translateX: dragX.value * 0.25 },
        { rotateY: `${rotateY}deg` },
        { skewY: `${skewY}deg` },
      ],
    };
  });

  // Shadow overlay animated opacity
  const shadowOpacityStyle = useAnimatedStyle(() => {
    const opacity = interpolate(
      Math.abs(dragX.value),
      [0, SCREEN_WIDTH * 0.5, SCREEN_WIDTH],
      [0, 0.45, 0.1],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <GestureDetector gesture={panGesture}>
        <View style={[styles.container, { backgroundColor: activeTheme.background }]}>
          {/* Spine depth shadow on left edge */}
          <View style={[styles.spineShadow, { backgroundColor: activeTheme.shadowColor }]} />

          {/* Underlay Page (Target page being revealed) */}
          <View style={[styles.pageCanvas, { backgroundColor: activeTheme.paperTexture }]}>
            {dragX.value < 0 && nextPage ? (
              <RenderTextContent
                page={nextPage}
                theme={activeTheme}
                fontSize={fontSize}
                fontFamily={fontFamily}
                lineHeight={lineHeight}
                marginWidth={marginWidth}
              />
            ) : dragX.value > 0 && prevPage ? (
              <RenderTextContent
                page={prevPage}
                theme={activeTheme}
                fontSize={fontSize}
                fontFamily={fontFamily}
                lineHeight={lineHeight}
                marginWidth={marginWidth}
              />
            ) : null}
          </View>

          {/* Main Animated Top Page */}
          <Animated.View
            style={[
              styles.pageCanvas,
              styles.topPageCanvas,
              { backgroundColor: activeTheme.paperTexture, borderColor: activeTheme.border },
              animatedPageStyle,
            ]}
          >
            {/* Header: Chapter Title & Bookmark Icon */}
            <View style={styles.headerRow}>
              <Text
                numberOfLines={1}
                style={[styles.headerTitle, { color: activeTheme.secondaryText }]}
              >
                {currentPage.chapterTitle}
              </Text>

              {isBookmarked && (
                <View style={[styles.bookmarkBadge, { backgroundColor: activeTheme.accent }]}>
                  <Text style={styles.bookmarkBadgeText}>★ Saved</Text>
                </View>
              )}
            </View>

            {/* Tap area to toggle overlays */}
            <Pressable style={styles.touchArea} onPress={onToggleOverlay}>
              <RenderTextContent
                page={currentPage}
                theme={activeTheme}
                fontSize={fontSize}
                fontFamily={fontFamily}
                lineHeight={lineHeight}
                marginWidth={marginWidth}
              />
            </Pressable>

            {/* Footer: Page numbers & progress */}
            <View style={styles.footerRow}>
              <Text style={[styles.footerText, { color: activeTheme.secondaryText }]}>
                {safePageIndex + 1} of {pages.length || 1}
              </Text>
              <Text style={[styles.footerText, { color: activeTheme.secondaryText }]}>
                {Math.round(((safePageIndex + 1) / (pages.length || 1)) * 100)}%
              </Text>
            </View>

            {/* 3D Skia Dynamic Curl Shadow */}
            <Canvas style={StyleSheet.absoluteFillObject} pointerEvents="none">
              <Group>
                <Path
                  path={`M 0,0 L ${SCREEN_WIDTH},0 L ${SCREEN_WIDTH},${SCREEN_HEIGHT} L 0,${SCREEN_HEIGHT} Z`}
                  color="transparent"
                >
                  <Shadow dx={-12} dy={0} blur={24} color="rgba(0,0,0,0.3)" />
                </Path>
              </Group>
            </Canvas>
          </Animated.View>

          {/* Spine Light Reflection Gradient */}
          <Animated.View
            pointerEvents="none"
            style={[styles.curlShadowOverlay, shadowOpacityStyle]}
          />
        </View>
      </GestureDetector>
    </GestureHandlerRootView>
  );
}

/**
 * Text Content Renderer with Drop-Cap for Chapter Starts
 */
function RenderTextContent({ page, theme, fontSize, fontFamily, lineHeight, marginWidth }) {
  const getFontFamilyStyle = () => {
    switch (fontFamily) {
      case 'sans-serif':
        return { fontFamily: 'System' };
      case 'monospace':
        return { fontFamily: 'Courier' };
      case 'Georgia':
        return { fontFamily: 'Georgia' };
      default:
        return { fontFamily: 'serif' };
    }
  };

  const textStyle = {
    color: theme.text,
    fontSize: fontSize,
    lineHeight: fontSize * lineHeight,
    ...getFontFamilyStyle(),
  };

  const textContent = page?.text || '';

  // Render drop cap if chapter start
  if (page?.isChapterStart && textContent.length > 2) {
    const firstChar = textContent.charAt(0);
    const restText = textContent.slice(1);

    return (
      <View style={[styles.textWrapper, { paddingHorizontal: marginWidth }]}>
        <View style={styles.dropCapRow}>
          <Text
            style={[
              styles.dropCapText,
              {
                color: theme.accent,
                fontSize: fontSize * 2.8,
                lineHeight: fontSize * 3.0,
                ...getFontFamilyStyle(),
              },
            ]}
          >
            {firstChar}
          </Text>
          <Text style={[styles.mainBodyText, textStyle, { flex: 1 }]}>{restText}</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.textWrapper, { paddingHorizontal: marginWidth }]}>
      <Text style={[styles.mainBodyText, textStyle]}>{textContent}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  spineShadow: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 6,
    zIndex: 10,
    opacity: 0.15,
  },
  pageCanvas: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    paddingTop: 56,
    paddingBottom: 48,
  },
  topPageCanvas: {
    zIndex: 5,
    borderLeftWidth: 1,
    elevation: 10,
    shadowOffset: { width: -4, height: 0 },
    shadowRadius: 12,
    shadowOpacity: 0.25,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    height: 36,
    marginBottom: 12,
  },
  headerTitle: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  bookmarkBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  bookmarkBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '700',
  },
  touchArea: {
    flex: 1,
  },
  textWrapper: {
    flex: 1,
    justifyContent: 'flex-start',
  },
  dropCapRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  dropCapText: {
    fontWeight: '800',
    marginRight: 8,
    marginTop: -4,
  },
  mainBodyText: {
    textAlign: 'left',
    letterSpacing: 0.2,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    height: 36,
    marginTop: 12,
  },
  footerText: {
    fontSize: 12,
    fontWeight: '500',
  },
  curlShadowOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000',
    zIndex: 8,
  },
});
