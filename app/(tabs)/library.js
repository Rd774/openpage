import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Alert,
  Image,
  AppState,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReaderStore } from '../../store/useReaderStore';
import { useAppTheme } from '../../components/ThemeContext';
import { formatFileSize } from '../../services/fileImporter';
import { removeBookFromLocalLibrary } from '../../services/libraryStorage';
import { SHAPES, SHADOWS, SPACING, TYPOGRAPHY, FONTS } from '../../constants/theme';

const LIBRARY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'inProgress', label: 'In Progress' },
  { id: 'favorites', label: 'Favourites' },
];

export default function LibraryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const {
    library,
    readingProgress,
    toggleFavorite,
    removeFromLibrary,
    dailyTimeReadSeconds,
    dailyMetrics,
    totalWpmWordsRead,
    totalWpmReadingSeconds,
    checkAndResetDailyTime,
  } = useReaderStore();

  useEffect(() => {
    checkAndResetDailyTime?.();
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState === 'active') {
        checkAndResetDailyTime?.();
      }
    });
    return () => subscription.remove();
  }, [checkAndResetDailyTime]);

  const [activeTab, setActiveTab] = useState('all');

  const filteredBooks = library.filter((book) => {
    const prog = readingProgress[book.id];
    if (activeTab === 'inProgress') {
      return prog && prog.progressPercent > 0 && prog.progressPercent < 100;
    }
    if (activeTab === 'favorites') {
      return book.isFavorite;
    }
    return true;
  });

  const totalBooks = library.length;

  // ── Daily reading time (resets each calendar day) & Cumulative WPM ─────────
  const todayDateStr = new Date().toLocaleDateString('en-CA');
  const todaySeconds = dailyMetrics?.[todayDateStr]?.secondsRead ?? dailyTimeReadSeconds ?? 0;
  const totalReadMinutes = Math.round(todaySeconds / 60);
  const displayWpm =
    totalWpmReadingSeconds > 0
      ? Math.round(totalWpmWordsRead / (totalWpmReadingSeconds / 60))
      : 0;

  // Delete triggered on long-press
  const handleDeleteBook = (book) => {
    Alert.alert(
      'Remove Document',
      `Are you sure you want to remove "${book.title}" from your library?\n\nNote: Highlights and notes remain safely preserved.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeBookFromLocalLibrary(book.id);
            removeFromLibrary(book.id);
          },
        },
      ]
    );
  };

  const scrollBottomClearance = Math.max(insets.bottom, 16) + 120;

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* ── Top Header: Clean left-aligned serif title (navigation lives in bottom tab bar) ── */}
      <View style={styles.header}>
        <Text style={[styles.screenTitle, { color: colors.ink }]} numberOfLines={1}>
          Library
        </Text>
      </View>

      {/* ── Metrics Bar: Borderless 3-column strip separated by hairlines ────── */}
      <View style={[styles.statsStrip, { borderBottomColor: colors.hairline }]}>
        <View style={styles.statColumn}>
          <Text
            numberOfLines={1}
            ellipsizeMode="clip"
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.statValue,
              {
                color: colors.ink,
                includeFontPadding: false,
                flexShrink: 0,
                letterSpacing: 0,
              },
            ]}
          >
            {totalBooks}
          </Text>
          <Text
            numberOfLines={1}
            ellipsizeMode="clip"
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.statLabel,
              {
                color: colors.secondary,
                includeFontPadding: false,
                flexShrink: 0,
                letterSpacing: 0,
              },
            ]}
          >
            BOOKS
          </Text>
        </View>

        <View style={[styles.statDivider, { backgroundColor: colors.hairline }]} />

        <View style={styles.statColumn}>
          <Text
            numberOfLines={1}
            ellipsizeMode="clip"
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.statValue,
              {
                color: colors.ink,
                includeFontPadding: false,
                flexShrink: 0,
                letterSpacing: 0,
              },
            ]}
          >
            {totalReadMinutes < 60
              ? `${totalReadMinutes}m`
              : `${Math.floor(totalReadMinutes / 60)}h ${totalReadMinutes % 60}m`}
          </Text>
          <Text
            numberOfLines={1}
            ellipsizeMode="clip"
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.statLabel,
              {
                color: colors.secondary,
                includeFontPadding: false,
                flexShrink: 0,
                letterSpacing: 0,
              },
            ]}
          >
            TIME READ
          </Text>
        </View>

        <View style={[styles.statDivider, { backgroundColor: colors.hairline }]} />

        <View style={styles.statColumn}>
          <Text
            numberOfLines={1}
            ellipsizeMode="clip"
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.statValue,
              {
                color: colors.ink,
                includeFontPadding: false,
                flexShrink: 0,
                letterSpacing: 0,
              },
            ]}
          >
            {displayWpm > 0 ? displayWpm : '—'}
          </Text>
          <Text
            numberOfLines={1}
            ellipsizeMode="clip"
            allowFontScaling={false}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={[
              styles.statLabel,
              {
                color: colors.secondary,
                includeFontPadding: false,
                flexShrink: 0,
                letterSpacing: 0,
              },
            ]}
          >
            WPM
          </Text>
        </View>
      </View>

      {/* ── Filters: Text tabs with a 20dp accent underline ─────────────────── */}
      <View style={styles.filterSection}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.filterScroll}
          contentContainerStyle={styles.filterRow}
        >
          {LIBRARY_TABS.map((tab) => {
            const isSelected = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                style={({ pressed }) => [
                  styles.filterTab,
                  pressed && { opacity: 0.7 },
                ]}
                onPress={() => setActiveTab(tab.id)}
              >
                <Text
                  numberOfLines={1}
                  ellipsizeMode="clip"
                  allowFontScaling={false}
                  style={[
                    styles.filterText,
                    {
                      color: isSelected ? colors.ink : colors.secondary,
                      includeFontPadding: false,
                      flexShrink: 0,
                      letterSpacing: 0,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
                {isSelected && (
                  <View style={[styles.activeUnderline, { backgroundColor: colors.accent }]} />
                )}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* ── Book List: Unboxed rows on paper background, split by hairlines ─── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollBottomClearance }]}
      >
        {filteredBooks.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              No documents found
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.secondary }]}>
              Tap the + button at the bottom to import your first document.
            </Text>
          </View>
        ) : (
          filteredBooks.map((book, index) => {
            const prog = readingProgress[book.id] || { progressPercent: 0, currentPage: 0 };
            const percent = prog.progressPercent || 0;
            const displaySize = book.fileSizeFormatted || formatFileSize(book.fileSize);
            const formatStr = (book.fileType || 'Doc').toUpperCase();
            const metaLine = `${formatStr} · ${displaySize}`;

            return (
              <View key={book.id}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  style={styles.bookRow}
                  onPress={() => router.push(`/book/${book.id}`)}
                  onLongPress={() => handleDeleteBook(book)}
                  delayLongPress={500}
                >
                  {/* 56 by 84 Cover Image with soft shadow */}
                  <View style={[styles.coverContainer, SHADOWS.cover, { backgroundColor: colors.surface }]}>
                    {book.thumbnail || book.coverImage || book.cover ? (
                      <Image
                        source={{ uri: book.thumbnail || book.coverImage || book.cover }}
                        style={styles.coverImage}
                        resizeMode="cover"
                      />
                    ) : (
                      <View style={[styles.coverPlaceholder, { backgroundColor: colors.activeTint }]}>
                        <Ionicons
                          name="document-text-outline"
                          size={24}
                          color={colors.secondary}
                        />
                      </View>
                    )}
                  </View>

                  {/* Book Metadata Column */}
                  <View style={styles.bookDetails}>
                    <Text numberOfLines={2} ellipsizeMode="tail" style={[styles.bookTitle, { color: colors.ink }]}>
                      {book.title}
                    </Text>

                    <Text numberOfLines={1} style={[styles.bookAuthor, { color: colors.secondary }]}>
                      {book.author || 'Unknown Author'}
                    </Text>

                    <Text style={[styles.bookMeta, { color: colors.secondary }]}>
                      {metaLine}
                    </Text>

                    {/* 2dp thin progress line with percentage at the end */}
                    <View style={styles.progressRow}>
                      <View style={[styles.progressTrack, { backgroundColor: colors.track }]}>
                        <View
                          style={[
                            styles.progressFill,
                            {
                              width: `${percent}%`,
                              backgroundColor: colors.accent,
                            },
                          ]}
                        />
                      </View>
                      <Text style={[styles.progressText, { color: colors.secondary }]}>
                        {percent}%
                      </Text>
                    </View>
                  </View>

                  {/* Right-side elements container (favorite heart icon) */}
                  <View style={styles.rightActions}>
                    <TouchableOpacity
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                      onPress={() => toggleFavorite(book.id)}
                      activeOpacity={0.6}
                      style={styles.heartButton}
                    >
                      <Ionicons
                        name={book.isFavorite ? 'heart' : 'heart-outline'}
                        size={18}
                        color={book.isFavorite ? colors.accent : colors.secondary}
                      />
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>

                {/* Hairline row divider */}
                {index < filteredBooks.length - 1 && (
                  <View style={[styles.rowDivider, { backgroundColor: colors.hairline }]} />
                )}
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.sideMargin,
    paddingTop: 16,
    paddingBottom: 16,
  },
  screenTitle: {
    ...TYPOGRAPHY.screenTitle,
    flex: 1,
  },
  statsStrip: {
    flexDirection: 'row',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 12,
    paddingHorizontal: 0,
    borderBottomWidth: SPACING.hairline,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 0,
  },
  statValue: {
    ...TYPOGRAPHY.statNumber,
    width: '100%',
    textAlign: 'center',
    includeFontPadding: false,
    flexShrink: 0,
    letterSpacing: 0,
  },
  statLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0,
    textTransform: 'uppercase',
    marginTop: 4,
    width: '100%',
    textAlign: 'center',
    includeFontPadding: false,
    flexShrink: 0,
  },
  statDivider: {
    width: 1,
    height: 32,
    flexShrink: 0,
  },
  filterSection: {
    flexShrink: 0,
    paddingTop: 16,
    paddingBottom: 12,
  },
  filterScroll: {
    flexGrow: 0,
    flexShrink: 0,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 22,
    paddingLeft: SPACING.sideMargin,
    paddingRight: 16,
  },
  filterTab: {
    flexShrink: 0,
    alignItems: 'center',
    paddingHorizontal: 2,
    paddingBottom: 4,
  },
  filterText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
    includeFontPadding: false,
    flexShrink: 0,
    letterSpacing: 0,
  },
  activeUnderline: {
    width: 20,
    height: 2,
    borderRadius: 1,
    marginTop: 4,
  },
  scrollContent: {
    paddingHorizontal: SPACING.sideMargin,
    paddingTop: 8,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 18,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    minHeight: 80,
  },
  coverContainer: {
    width: 56,
    height: 84,
    borderRadius: SHAPES.coverRadius,
    overflow: 'hidden',
    flexShrink: 0,
  },
  coverImage: {
    width: '100%',
    height: '100%',
    borderRadius: SHAPES.coverRadius,
  },
  coverPlaceholder: {
    width: '100%',
    height: '100%',
    borderRadius: SHAPES.coverRadius,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookDetails: {
    flex: 1,
    marginHorizontal: 12,
    justifyContent: 'center',
    minWidth: 0,
  },
  bookTitle: {
    ...TYPOGRAPHY.bookRowTitle,
    marginBottom: 2,
  },
  bookAuthor: {
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    marginBottom: 4,
  },
  bookMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    marginBottom: 8,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  progressTrack: {
    flex: 1,
    height: 2,
    borderRadius: 1,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 1,
  },
  progressText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    minWidth: 28,
    flexShrink: 0,
  },
  rightActions: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartButton: {
    padding: 6,
    flexShrink: 0,
  },
  rowDivider: {
    height: SPACING.hairline,
    width: '100%',
  },
});
