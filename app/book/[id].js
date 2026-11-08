import React, { useState, useEffect } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReaderStore } from '../../store/useReaderStore';
import { useAppTheme } from '../../components/ThemeContext';
import { getBookById, removeBookFromLocalLibrary, updateBookThumbnail } from '../../services/libraryStorage';
import { formatFileSize } from '../../services/fileImporter';
import { getAnnotationsForBook } from '../../services/annotationStorage';
import {
  SHAPES,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
  FONTS,
  formatQuietDate,
} from '../../constants/theme';

export default function BookDetailScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();

  const { library, readingProgress, removeFromLibrary, updateBookCover } =
    useReaderStore();

  const [book, setBook] = useState(null);
  const [annotationsCount, setAnnotationsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadBookData() {
      if (!id) return;
      setLoading(true);

      const storeItem = library.find((b) => b.id === id);
      if (storeItem) {
        setBook(storeItem);
      } else {
        const stored = await getBookById(id);
        setBook(stored);
      }

      try {
        const notes = await getAnnotationsForBook(id);
        setAnnotationsCount(notes.length);
      } catch {
        setAnnotationsCount(0);
      }

      setLoading(false);
    }

    loadBookData();
  }, [id, library]);

  if (loading) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="small" color={colors.accent} />
      </View>
    );
  }

  if (!book) {
    return (
      <View style={[styles.loaderContainer, { backgroundColor: colors.background, paddingTop: insets.top }]}>
        <Text style={[styles.title, { color: colors.ink }]}>Document Not Found</Text>
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: colors.accent, marginTop: 16 }]}
          onPress={() => router.back()}
          activeOpacity={0.8}
        >
          <Text style={styles.primaryBtnText}>Return to Library</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const progress = readingProgress[book.id];
  const percent = progress?.progressPercent || 0;
  const currentPageNumber = (progress?.currentPage || 0) + 1;
  const fileTypeUpper = (book.fileType || 'DOC').toUpperCase();
  const displaySize = book.fileSizeFormatted || formatFileSize(book.fileSize);
  const addedDateStr = formatQuietDate(book.dateAdded || book.createdAt || Date.now());
  const metaLine = `${fileTypeUpper} · ${displaySize}${addedDateStr ? ` · Added ${addedDateStr}` : ''}`;
  const isPdf = fileTypeUpper === 'PDF' || (book.localPath || '').toLowerCase().endsWith('.pdf');
  const localFileUri = book.localPath ? (book.localPath.startsWith('file://') ? book.localPath : `file://${book.localPath}`) : '';

  const handleStartReading = () => {
    router.push(`/reader/${book.id}`);
  };

  const handleDelete = () => {
    Alert.alert(
      'Remove Document',
      `Are you sure you want to remove "${book.title}" from your library?\n\nNote: Highlights and notes remain safely preserved in annotations.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeBookFromLocalLibrary(book.id);
            removeFromLibrary(book.id);
            router.replace('/(tabs)/library');
          },
        },
      ]
    );
  };

  // Background thumbnail generator HTML for Page 1 of PDF
  const thumbnailGeneratorHtml = isPdf && !book.thumbnail && !book.cover && localFileUri ? `
    <!DOCTYPE html><html><head>
    <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"></script>
    </head><body><canvas id="c"></canvas>
    <script>
      (function() {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        pdfjsLib.getDocument({ url: "${localFileUri}" }).promise.then(function(doc) {
          return doc.getPage(1);
        }).then(function(page) {
          var vp = page.getViewport({ scale: 0.55 });
          var c = document.getElementById('c');
          c.width = vp.width;
          c.height = vp.height;
          return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function() {
            var thumb = c.toDataURL('image/jpeg', 0.7);
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'THUMBNAIL_READY', thumbnail: thumb }));
          });
        }).catch(function(err) { console.warn(err); });
      })();
    </script>
    </body></html>
  ` : null;

  const handleThumbnailMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);
      if (data.type === 'THUMBNAIL_READY' && data.thumbnail) {
        setBook((prev) => ({
          ...prev,
          cover: data.thumbnail,
          thumbnail: data.thumbnail,
          coverImage: data.thumbnail,
        }));
        updateBookThumbnail(book.id, data.thumbnail);
        updateBookCover(book.id, data.thumbnail);
      }
    } catch {}
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Hidden thumbnail generator for initial PDF cover extraction */}
      {thumbnailGeneratorHtml && (
        <View style={styles.hiddenThumbnailWebView}>
          <WebView
            source={{ html: thumbnailGeneratorHtml, baseUrl: 'file://' }}
            allowFileAccess
            allowFileAccessFromFileURLs
            allowUniversalAccessFromFileURLs
            originWhitelist={['*']}
            onMessage={handleThumbnailMessage}
          />
        </View>
      )}

      {/* ── Top Bar: Back arrow and overflow menu ('⋮') ─────────────────────── */}
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.6}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="chevron-back" size={24} color={colors.ink} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleDelete}
          activeOpacity={0.6}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="ellipsis-vertical" size={20} color={colors.ink} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 40 }]}
      >
        {/* ── Large Centred Cover: 160 by 240 with one soft shadow ───────────── */}
        <View style={styles.coverWrapper}>
          <View style={[styles.coverContainer, SHADOWS.cover, { backgroundColor: colors.surface }]}>
            {book.cover || book.thumbnail || book.coverImage ? (
              <Image
                source={{ uri: book.cover || book.thumbnail || book.coverImage }}
                style={styles.coverImage}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.coverPlaceholder, { backgroundColor: colors.activeTint }]}>
                <Ionicons
                  name="document-text-outline"
                  size={48}
                  color={colors.secondary}
                />
              </View>
            )}
          </View>
        </View>

        {/* ── Title, Author, One Grey Meta Line ──────────────────────────────── */}
        <View style={styles.metaContainer}>
          <Text style={[styles.title, { color: colors.ink }]}>{book.title}</Text>
          <Text style={[styles.author, { color: colors.secondary }]}>
            {book.author || 'Unknown Author'}
          </Text>
          <Text style={[styles.metaLine, { color: colors.secondary }]}>{metaLine}</Text>
        </View>

        {/* ── Thin Progress Stated Once: Page 24 on left, 10% on right ───────── */}
        <View style={styles.progressContainer}>
          <View style={styles.progressLabelRow}>
            <Text style={[styles.progressSideText, { color: colors.secondary }]}>
              Page {currentPageNumber}
            </Text>
            <Text style={[styles.progressSideText, { color: colors.secondary }]}>
              {percent}%
            </Text>
          </View>

          <View style={[styles.progressTrack, { backgroundColor: colors.track }]}>
            <View
              style={[
                styles.progressFill,
                { width: `${percent}%`, backgroundColor: colors.accent },
              ]}
            />
          </View>
        </View>

        {/* ── One Main Button: Full width, accent green, 12dp radius ─────────── */}
        <TouchableOpacity
          style={[styles.primaryBtn, { backgroundColor: colors.accent }]}
          onPress={handleStartReading}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryBtnText}>
            {percent > 0 ? 'Continue reading' : 'Start reading'}
          </Text>
        </TouchableOpacity>

        {/* ── Highlights as a Plain Text Action: Highlights (X) ──────────────── */}
        <TouchableOpacity
          style={styles.highlightsTextAction}
          onPress={handleStartReading}
          activeOpacity={0.6}
        >
          <Text style={[styles.highlightsActionText, { color: colors.secondary }]}>
            Highlights ({annotationsCount})
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loaderContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  hiddenThumbnailWebView: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
    pointerEvents: 'none',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.sideMargin,
    paddingTop: 12,
    paddingBottom: 8,
  },
  scrollContent: {
    paddingHorizontal: SPACING.sideMargin,
    alignItems: 'center',
  },
  coverWrapper: {
    marginTop: 20,
    marginBottom: 24,
    alignItems: 'center',
  },
  coverContainer: {
    width: 160,
    height: 240,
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
  metaContainer: {
    alignItems: 'center',
    width: '100%',
    marginBottom: 28,
  },
  title: {
    ...TYPOGRAPHY.detailsTitle,
    textAlign: 'center',
    marginBottom: 6,
  },
  author: {
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 8,
  },
  metaLine: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    textAlign: 'center',
  },
  progressContainer: {
    width: '100%',
    marginBottom: 24,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  progressSideText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
  },
  progressTrack: {
    width: '100%',
    height: 2,
    borderRadius: 1,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 1,
  },
  primaryBtn: {
    width: '100%',
    height: 52,
    borderRadius: SHAPES.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  primaryBtnText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  highlightsTextAction: {
    paddingVertical: 8,
    alignItems: 'center',
  },
  highlightsActionText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
  },
});
