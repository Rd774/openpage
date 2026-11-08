import React, { useState, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReaderStore } from '../../store/useReaderStore';
import { useAppTheme } from '../../components/ThemeContext';
import { pickAndImportBook, formatFileSize } from '../../services/fileImporter';
import { removeBookFromLocalLibrary } from '../../services/libraryStorage';
import { SHAPES, SHADOWS, SPACING, TYPOGRAPHY, FONTS } from '../../constants/theme';

const LIBRARY_TABS = [
  { id: 'all', label: 'All' },
  { id: 'inProgress', label: 'In progress' },
  { id: 'favorites', label: 'Favourites' },
];

export default function LibraryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const { library, readingProgress, toggleFavorite, removeFromLibrary, addToLibrary } =
    useReaderStore();

  const [activeTab, setActiveTab] = useState('all');
  const [importing, setImporting] = useState(false);
  const [importStatus, setImportStatus] = useState('');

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

  // ── Real reading analytics ─────────────────────────────────────────────────
  const { totalReadMinutes, avgWpm } = useMemo(() => {
    const allProgress = Object.values(readingProgress);

    // Total active reading time in minutes across all books
    const totalMins = allProgress.reduce((acc, p) => acc + (p.totalReadMinutes || 0), 0);

    // Calculate WPM: filter out outliers and sessions under 3 seconds
    const WORDS_PER_PAGE = 250;
    let wpmTotal = 0;
    let wpmCount = 0;
    allProgress.forEach((p) => {
      if (p.wpm && p.wpm >= 40 && p.wpm <= 1000) {
        wpmTotal += p.wpm;
        wpmCount++;
      } else {
        const mins = p.totalReadMinutes || 0;
        const pages = p.currentPage || 0;
        // Require meaningful reading time (> 0.2 min)
        if (mins > 0.2 && pages > 0) {
          const w = Math.round((pages * WORDS_PER_PAGE) / mins);
          if (w >= 40 && w <= 800) {
            wpmTotal += w;
            wpmCount++;
          }
        }
      }
    });

    const avgWpmCalc = wpmCount > 0 ? Math.round(wpmTotal / wpmCount) : 0;

    return {
      totalReadMinutes: Math.round(totalMins),
      avgWpm: avgWpmCalc,
    };
  }, [readingProgress]);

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

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* ── Top Header: Left-aligned serif title, single plus icon at right ──── */}
      <View style={styles.header}>
        <Text style={[styles.screenTitle, { color: colors.ink }]} numberOfLines={1}>
          Library
        </Text>
        <TouchableOpacity
          onPress={handleImport}
          activeOpacity={0.6}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          disabled={importing}
        >
          {importing ? (
            <ActivityIndicator size="small" color={colors.ink} />
          ) : (
            <Ionicons name="add" size={24} color={colors.ink} />
          )}
        </TouchableOpacity>
      </View>

      {/* ── Metrics Bar: Borderless 3-column strip separated by hairlines ────── */}
      <View style={[styles.statsStrip, { borderBottomColor: colors.hairline }]}>
        <View style={styles.statColumn}>
          <Text style={[styles.statValue, { color: colors.ink }]} numberOfLines={1}>{totalBooks}</Text>
          <Text style={[styles.statLabel, { color: colors.secondary }]} numberOfLines={1}>BOOKS</Text>
        </View>

        <View style={[styles.statDivider, { backgroundColor: colors.hairline }]} />

        <View style={styles.statColumn}>
          <Text style={[styles.statValue, { color: colors.ink }]} numberOfLines={1}>
            {totalReadMinutes < 60
              ? `${totalReadMinutes}m`
              : `${Math.floor(totalReadMinutes / 60)}h ${totalReadMinutes % 60}m`}
          </Text>
          <Text style={[styles.statLabel, { color: colors.secondary }]} numberOfLines={1}>TIME READ</Text>
        </View>

        <View style={[styles.statDivider, { backgroundColor: colors.hairline }]} />

        <View style={styles.statColumn}>
          <Text style={[styles.statValue, { color: colors.ink }]} numberOfLines={1}>
            {avgWpm > 0 ? avgWpm : '—'}
          </Text>
          <Text style={[styles.statLabel, { color: colors.secondary }]} numberOfLines={1}>WPM</Text>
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
                numberOfLines={1}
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
        contentContainerStyle={[styles.scrollContent, { paddingBottom: SPACING.bottomScrollClearance }]}
      >
        {filteredBooks.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              No documents in this view
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.secondary }]}>
              Tap the plus icon at the top right to import your documents.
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
                    <Text numberOfLines={1} style={[styles.bookTitle, { color: colors.ink }]}>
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

                  {/* Subtle outline heart icon */}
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

      {/* Import status toast if active */}
      {!!importStatus && (
        <View style={[styles.importToast, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
          <ActivityIndicator size="small" color={colors.accent} />
          <Text style={[styles.importToastText, { color: colors.ink }]}>{importStatus}</Text>
        </View>
      )}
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
    paddingRight: 12,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sideMargin,
    paddingVertical: 14,
    borderBottomWidth: SPACING.hairline,
  },
  statColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    ...TYPOGRAPHY.statNumber,
    textAlign: 'center',
  },
  statLabel: {
    ...TYPOGRAPHY.sectionLabel,
    marginTop: 4,
    textAlign: 'center',
    paddingHorizontal: 2,
  },
  statDivider: {
    width: 1,
    height: 32,
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACING.sideMargin,
    paddingTop: 16,
    paddingBottom: 12,
    gap: 20,
  },
  filterTab: {
    alignItems: 'center',
    paddingBottom: 4,
    flexShrink: 0,
  },
  filterText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
    flexShrink: 0,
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
    paddingVertical: 16,
  },
  coverContainer: {
    width: 56,
    height: 84,
    borderRadius: SHAPES.coverRadius,
    overflow: 'hidden',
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
    marginLeft: 16,
    marginRight: 12,
    justifyContent: 'center',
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
  },
  heartButton: {
    padding: 6,
  },
  rowDivider: {
    height: SPACING.hairline,
    width: '100%',
  },
  importToast: {
    position: 'absolute',
    bottom: 90,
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
});
