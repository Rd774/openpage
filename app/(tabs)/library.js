import React, { useState, useMemo, useEffect } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  AppState,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReaderStore } from '../../store/useReaderStore';
import { useAppTheme } from '../../components/ThemeContext';
import { pickAndImportBook, formatFileSize } from '../../services/fileImporter';
import { removeBookFromLocalLibrary } from '../../services/libraryStorage';
import { getAllAnnotations } from '../../services/annotationStorage';
import { SHAPES, SHADOWS, SPACING, TYPOGRAPHY, FONTS, formatQuietDate } from '../../constants/theme';

const LIBRARY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'inProgress', label: 'In progress' },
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
    addToLibrary,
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
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState('');

  // ── Global Highlights Modal State ──────────────────────────────────────────
  const [globalHighlightsVisible, setGlobalHighlightsVisible] = useState(false);
  const [allHighlights, setAllHighlights] = useState([]);
  const [loadingHighlights, setLoadingHighlights] = useState(false);

  const handleOpenGlobalHighlights = async () => {
    setLoadingHighlights(true);
    setGlobalHighlightsVisible(true);
    try {
      const all = await getAllAnnotations();
      const list = [];
      Object.entries(all || {}).forEach(([bookId, annList]) => {
        const foundBook = library.find((b) => b.id === bookId);
        if (Array.isArray(annList)) {
          annList.forEach((ann) => {
            list.push({
              ...ann,
              bookId,
              bookTitle: foundBook?.title || 'Document',
              page: ann.page || ann.chapterIndex || 1,
            });
          });
        }
      });
      // Sort newest first
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setAllHighlights(list);
    } catch (err) {
      console.warn('Error fetching all annotations:', err);
    } finally {
      setLoadingHighlights(false);
    }
  };

  const handleSelectGlobalHighlight = (item) => {
    setGlobalHighlightsVisible(false);
    const targetPage = item.page || item.chapterIndex || 1;
    router.push({
      pathname: `/reader/${item.bookId}`,
      params: {
        page: String(targetPage),
        flashHighlightId: String(item.id),
      },
    });
  };

  // Group all highlights by book for dedicated Book Container Cards
  const highlightsByBook = useMemo(() => {
    const map = new Map();
    allHighlights.forEach((item) => {
      const bId = item.bookId || 'unknown';
      if (!map.has(bId)) {
        const foundBook = library.find((b) => b.id === bId);
        map.set(bId, {
          bookId: bId,
          bookTitle: item.bookTitle || foundBook?.title || 'Document',
          items: [],
        });
      }
      map.get(bId).items.push(item);
    });
    return Array.from(map.values());
  }, [allHighlights, library]);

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

  // ── Import local EPUB / PDF / TXT ──────────────────────────────────────────
  const handleImport = async () => {
    if (importing) return;
    setImporting(true);
    setImportStatus('Opening document picker...');

    try {
      const book = await pickAndImportBook((status) => setImportStatus(status));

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
      Alert.alert('Import Failed', err.message || 'Could not import the selected file.');
    } finally {
      setImporting(false);
      setImportStatus('');
    }
  };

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

  const floatingBottom = Math.max(insets.bottom, 16) + 38;

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* ── Top Header: Left-aligned serif title + Highlight pen & Settings icons at right ──── */}
      <View style={styles.header}>
        <Text style={[styles.screenTitle, { color: colors.ink }]} numberOfLines={1}>
          Library
        </Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            onPress={handleOpenGlobalHighlights}
            activeOpacity={0.6}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="create-outline" size={22} color={colors.ink} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/metrics')}
            activeOpacity={0.6}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="bar-chart-outline" size={21} color={colors.ink} />
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => router.push('/(tabs)/settings')}
            activeOpacity={0.6}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Ionicons name="settings-outline" size={22} color={colors.ink} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Metrics Bar: Borderless 3-column strip separated by hairlines ────── */}
      <View style={[styles.statsStrip, { borderBottomColor: colors.hairline }]}>
        <View style={styles.statColumn}>
          <Text style={[styles.statValue, { color: colors.ink }]} allowFontScaling={false}>{totalBooks}</Text>
          <Text style={[styles.statLabel, { color: colors.secondary }]} allowFontScaling={false}>BOOKS</Text>
        </View>

        <View style={[styles.statDivider, { backgroundColor: colors.hairline }]} />

        <View style={styles.statColumn}>
          <Text style={[styles.statValue, { color: colors.ink }]} allowFontScaling={false}>
            {totalReadMinutes < 60
              ? `${totalReadMinutes}m`
              : `${Math.floor(totalReadMinutes / 60)}h ${totalReadMinutes % 60}m`}
          </Text>
          <Text style={[styles.statLabel, { color: colors.secondary }]} allowFontScaling={false}>TIME READ</Text>
        </View>

        <View style={[styles.statDivider, { backgroundColor: colors.hairline }]} />

        <View style={styles.statColumn}>
          <Text style={[styles.statValue, { color: colors.ink }]} allowFontScaling={false}>
            {displayWpm > 0 ? displayWpm : '—'}
          </Text>
          <Text style={[styles.statLabel, { color: colors.secondary }]} allowFontScaling={false}>WPM</Text>
        </View>
      </View>

      {/* ── Filters: Text tabs with a 20dp accent underline ─────────────────── */}
      <View style={styles.filterRow}>
        {LIBRARY_TABS.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={styles.filterTab}
              onPress={() => setActiveTab(tab.id)}
              activeOpacity={0.7}
            >
              <Text
                allowFontScaling={false}
                style={[
                  styles.filterText,
                  { color: isSelected ? colors.ink : colors.secondary },
                ]}
              >
                {tab.label}
              </Text>
              {isSelected && (
                <View style={[styles.activeUnderline, { backgroundColor: colors.accent }]} />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Book List: Unboxed rows on paper background, split by hairlines ─── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: floatingBottom + 70 }]}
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

      {/* ── Floating Action Button: Import document, bottom-center ─────────── */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.accent, bottom: floatingBottom }]}
        onPress={handleImport}
        disabled={importing}
        activeOpacity={0.85}
      >
        {importing ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : (
          <Ionicons name="add" size={28} color="#FFFFFF" />
        )}
      </TouchableOpacity>

      {/* Import status toast if active */}
      {!!importStatus && (
        <View style={[styles.importToast, { backgroundColor: colors.surface, borderColor: colors.hairline, bottom: floatingBottom + 68 }]}>
          <ActivityIndicator size="small" color={colors.accent} />
          <Text style={[styles.importToastText, { color: colors.ink }]}>{importStatus}</Text>
        </View>
      )}

      {/* ══ GLOBAL HIGHLIGHTS SHEET ═══════════════════════════════════════ */}
      <Modal
        visible={globalHighlightsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setGlobalHighlightsVisible(false)}
      >
        <View style={styles.sheetOverlay}>
          <View
            style={[
              styles.sheetPanel,
              {
                backgroundColor: colors.surface,
                paddingBottom: insets.bottom + 20,
              },
            ]}
          >
            {/* Drag Handle */}
            <View style={[styles.sheetDragHandle, { backgroundColor: colors.hairline }]} />

            {/* Header: Title, count, and close icon */}
            <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleRow}>
                <Ionicons name="create-outline" size={20} color={colors.accent} style={{ marginRight: 8 }} />
                <Text style={[styles.sheetTitle, { color: colors.ink }]}>All Highlights</Text>
                {allHighlights.length > 0 && (
                  <Text style={[styles.sheetCount, { color: colors.secondary }]}>
                    {allHighlights.length}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                onPress={() => setGlobalHighlightsVisible(false)}
                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                activeOpacity={0.6}
              >
                <Ionicons name="close" size={22} color={colors.secondary} />
              </TouchableOpacity>
            </View>

            {loadingHighlights ? (
              <View style={styles.sheetLoading}>
                <ActivityIndicator size="small" color={colors.accent} />
              </View>
            ) : allHighlights.length === 0 ? (
              <View style={styles.sheetEmpty}>
                <Text style={[styles.sheetEmptyTitle, { color: colors.ink }]}>No highlights yet</Text>
                <Text style={[styles.sheetEmptyText, { color: colors.secondary }]}>
                  Highlights and notes you save while reading will appear here across all your documents.
                </Text>
              </View>
            ) : (
              <ScrollView
                style={styles.sheetScrollView}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
              >
                {highlightsByBook.map((group) => (
                  <View
                    key={group.bookId}
                    style={[
                      styles.bookHighlightContainer,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.hairline,
                      },
                    ]}
                  >
                    {/* Dedicated Book Container Header */}
                    <View style={[styles.bookContainerHeader, { borderBottomColor: colors.hairline }]}>
                      <View style={styles.bookTitleLeft}>
                        <Ionicons name="book-outline" size={16} color={colors.accent} style={{ marginRight: 6 }} />
                        <Text numberOfLines={1} style={[styles.bookContainerTitle, { color: colors.ink }]}>
                          {group.bookTitle}
                        </Text>
                      </View>
                      <View style={[styles.bookHighlightCountBadge, { backgroundColor: colors.activeTint }]}>
                        <Text style={[styles.bookHighlightCountBadgeText, { color: colors.accent }]}>
                          {group.items.length} {group.items.length === 1 ? 'highlight' : 'highlights'}
                        </Text>
                      </View>
                    </View>

                    {/* All Highlights inside this Book Container */}
                    {group.items.map((item, itemIdx) => {
                      const isLast = itemIdx === group.items.length - 1;
                      const dateStr = formatQuietDate(item.createdAt);
                      return (
                        <TouchableOpacity
                          key={item.id}
                          activeOpacity={0.7}
                          onPress={() => handleSelectGlobalHighlight(item)}
                          style={[
                            styles.highlightItemBlock,
                            !isLast && [styles.highlightItemDivider, { borderBottomColor: colors.hairline }],
                          ]}
                        >
                          {/* Metadata Header: Page X • Date */}
                          <View style={styles.highlightMetaRow}>
                            <Text style={[styles.highlightMetaText, { color: colors.secondary }]}>
                              Page {item.page} • {dateStr}
                            </Text>
                          </View>

                          {/* Quoted Text (cleanly separated, NO vertical line) */}
                          <Text style={[styles.highlightQuoteText, { color: colors.ink }]}>
                            “{item.text}”
                          </Text>

                          {/* User Note (if present) */}
                          {!!item.note && (
                            <View style={[styles.highlightNoteWrap, { backgroundColor: colors.activeTint }]}>
                              <Text style={[styles.highlightNoteText, { color: colors.ink }]}>
                                {item.note}
                              </Text>
                            </View>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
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
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  screenTitle: {
    ...TYPOGRAPHY.screenTitle,
    flex: 1,
    paddingRight: 12,
  },
  statsStrip: {
    flexDirection: 'row',
    width: '100%',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderBottomWidth: SPACING.hairline,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  statValue: {
    ...TYPOGRAPHY.statNumber,
    textAlign: 'center',
  },
  statLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginTop: 4,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    height: 32,
    flexShrink: 0,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sideMargin,
    paddingTop: 16,
    paddingBottom: 12,
    gap: 24,
  },
  filterTab: {
    alignItems: 'center',
    paddingBottom: 4,
  },
  filterText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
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
  // Floating Action Button — bottom-center import trigger
  fab: {
    position: 'absolute',
    bottom: 28,
    left: '50%',
    transform: [{ translateX: -28 }],
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    ...SHADOWS.tabBar,
  },
  importToast: {
    position: 'absolute',
    bottom: 100,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: SHAPES.buttonRadius,
    borderWidth: 1,
  },
  importToastText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
  },
  // Global Highlights Sheet
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetPanel: {
    borderTopLeftRadius: SHAPES.sheetTopRadius,
    borderTopRightRadius: SHAPES.sheetTopRadius,
    paddingHorizontal: SPACING.sideMargin,
    paddingTop: 12,
    height: '78%',
    minHeight: '65%',
    maxHeight: '85%',
    width: '100%',
    ...SHADOWS.sheet,
  },
  sheetDragHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sheetTitle: {
    ...TYPOGRAPHY.sheetTitle,
    marginRight: 8,
  },
  sheetCount: {
    fontFamily: FONTS.sansRegular,
    fontSize: 16,
  },
  sheetLoading: {
    paddingVertical: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetEmpty: {
    paddingVertical: 48,
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  sheetEmptyTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 17,
    marginBottom: 6,
  },
  sheetEmptyText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  sheetScrollView: {
    flex: 1,
    width: '100%',
  },
  bookHighlightContainer: {
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
  },
  bookContainerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  bookTitleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  bookContainerTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 16,
  },
  bookHighlightCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  bookHighlightCountBadgeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '600',
  },
  highlightItemBlock: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  highlightItemDivider: {
    borderBottomWidth: 1,
  },
  highlightMetaRow: {
    marginBottom: 6,
  },
  highlightMetaText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
  },
  highlightQuoteText: {
    ...TYPOGRAPHY.quote,
    lineHeight: 22,
  },
  highlightNoteWrap: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  highlightNoteText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 18,
  },
});
