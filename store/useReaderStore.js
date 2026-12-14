import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@openpage_reader_store_v1';
const LIBRARY_KEY = '@openpage_library';
const ANALYTICS_KEY = '@openpage_analytics';

function getLocalDateString(d = new Date()) {
  return d.toLocaleDateString('en-CA'); // 'YYYY-MM-DD'
}

function getTimeOfDayBucket(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

function createEmptyDailyMetric() {
  return {
    secondsRead: 0,
    wordsRead: 0,
    pagesRead: 0,
    highlightsCount: 0,
    notesCount: 0,
    timeOfDaySeconds: {
      morning: 0,
      afternoon: 0,
      evening: 0,
      night: 0,
    },
  };
}

export const useReaderStore = create((set, get) => ({
  library: [],
  recentReads: [],
  readingProgress: {},

  theme: 'sepia',
  fontFamily: 'serif',
  fontSize: 18,
  lineHeight: 1.6,
  marginWidth: 20,
  soundEnabled: true,
  pageTurnAnimation: '3d-curl',

  // Persistent daily metrics dictionary keyed by 'YYYY-MM-DD'
  dailyMetrics: {},

  // True Cumulative WPM tracking
  totalWpmWordsRead: 0,
  totalWpmReadingSeconds: 0,

  // Daily Time Read tracking (resets each calendar day)
  dailyTimeReadSeconds: 0,
  lastReadDate: getLocalDateString(),

  // Revision counter bumped whenever annotations or Quick Notes change
  annotationsVersion: 0,

  isHydrated: false,

  hydrate: async () => {
    try {
      // 1. Hydrate library directly from @openpage_library
      let libraryList = [];
      const storedLibrary = await AsyncStorage.getItem(LIBRARY_KEY);
      if (storedLibrary) {
        libraryList = JSON.parse(storedLibrary);
      }

      // 2. Hydrate reader settings and reading progress
      const storedJson = await AsyncStorage.getItem(STORAGE_KEY);
      const today = getLocalDateString();
      if (storedJson) {
        const parsed = JSON.parse(storedJson);

        // Daily reading time & persistent metrics hydration
        const metricsMap = parsed.dailyMetrics || {};
        const todayMetrics = metricsMap[today];
        let dailySec = todayMetrics ? (todayMetrics.secondsRead || 0) : (parsed.dailyTimeReadSeconds || 0);
        let lastDate = parsed.lastReadDate || today;
        if (lastDate !== today) {
          dailySec = todayMetrics?.secondsRead || 0;
          lastDate = today;
        }

        // Clean accumulators (reset previously corrupted/inflated WPM accumulator e.g. 542 WPM)
        let wpmWords = parsed.totalWpmWordsRead || 0;
        let wpmSecs = parsed.totalWpmReadingSeconds || 0;
        if (wpmSecs > 0 && (wpmWords / (wpmSecs / 60) > 500 || wpmWords / (wpmSecs / 60) < 50)) {
          wpmWords = 0;
          wpmSecs = 0;
        }

        set({
          library: libraryList.length > 0 ? libraryList : (parsed.library || []),
          recentReads: parsed.recentReads || [],
          readingProgress: parsed.readingProgress || {},
          theme: parsed.theme || 'sepia',
          fontFamily: parsed.fontFamily || 'serif',
          fontSize: parsed.fontSize || 18,
          lineHeight: parsed.lineHeight || 1.6,
          marginWidth: parsed.marginWidth || 20,
          soundEnabled: parsed.soundEnabled ?? true,
          pageTurnAnimation: parsed.pageTurnAnimation || '3d-curl',
          dailyMetrics: metricsMap,
          totalWpmWordsRead: wpmWords,
          totalWpmReadingSeconds: wpmSecs,
          dailyTimeReadSeconds: dailySec,
          lastReadDate: lastDate,
          isHydrated: true,
        });
      } else {
        set({
          library: libraryList,
          dailyMetrics: {},
          lastReadDate: today,
          dailyTimeReadSeconds: 0,
          totalWpmWordsRead: 0,
          totalWpmReadingSeconds: 0,
          isHydrated: true,
        });
      }
    } catch (e) {
      console.error('Failed to hydrate OpenPage store:', e);
      set({ isHydrated: true });
    }
  },

  _saveState: async () => {
    try {
      const state = get();
      const payload = {
        library: state.library,
        recentReads: state.recentReads,
        readingProgress: state.readingProgress,
        theme: state.theme,
        fontFamily: state.fontFamily,
        fontSize: state.fontSize,
        lineHeight: state.lineHeight,
        marginWidth: state.marginWidth,
        soundEnabled: state.soundEnabled,
        pageTurnAnimation: state.pageTurnAnimation,
        dailyMetrics: state.dailyMetrics,
        totalWpmWordsRead: state.totalWpmWordsRead,
        totalWpmReadingSeconds: state.totalWpmReadingSeconds,
        dailyTimeReadSeconds: state.dailyTimeReadSeconds,
        lastReadDate: state.lastReadDate,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      await AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(state.library));

      // Persist real-time analytics to dedicated key (@openpage_analytics)
      const dailyMinutes = Math.round((state.dailyTimeReadSeconds || 0) / 60);
      const computedWpm = state.totalWpmReadingSeconds > 0
        ? Math.round(state.totalWpmWordsRead / (state.totalWpmReadingSeconds / 60))
        : 0;

      const analytics = {
        totalItems: state.library.length,
        totalReadMinutes: dailyMinutes,
        dailyTimeReadSeconds: state.dailyTimeReadSeconds,
        lastReadDate: state.lastReadDate,
        totalWpmWordsRead: state.totalWpmWordsRead,
        totalWpmReadingSeconds: state.totalWpmReadingSeconds,
        dailyMetrics: state.dailyMetrics,
        wpm: computedWpm,
        lastUpdated: new Date().toISOString(),
      };
      AsyncStorage.setItem(ANALYTICS_KEY, JSON.stringify(analytics)).catch(() => {});
    } catch (e) {
      console.error('Failed to persist OpenPage store:', e);
    }
  },

  checkAndResetDailyTime: () => {
    const today = getLocalDateString();
    const { lastReadDate, dailyMetrics } = get();
    if (lastReadDate !== today) {
      const todaySec = dailyMetrics?.[today]?.secondsRead || 0;
      set({ dailyTimeReadSeconds: todaySec, lastReadDate: today });
      get()._saveState();
    }
  },

  setLibrary: (books = []) => {
    set({ library: books });
    AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(books)).catch(() => {});
    get()._saveState();
  },

  addToLibrary: (book) => {
    const { library } = get();
    const exists = library.some((b) => b.id === book.id);
    let updated;
    if (exists) {
      updated = library.map((b) => (b.id === book.id ? { ...b, ...book } : b));
    } else {
      updated = [{ ...book, dateAdded: new Date().toISOString(), isFavorite: false }, ...library];
    }
    set({ library: updated });
    AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(updated)).catch(() => {});
    get()._saveState();
  },

  updateBookCover: (bookId, thumbnail) => {
    const { library } = get();
    const updated = library.map((b) =>
      b.id === bookId
        ? {
            ...b,
            cover: thumbnail,
            thumbnail: thumbnail,
            coverImage: thumbnail,
          }
        : b
    );
    set({ library: updated });
    AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(updated)).catch(() => {});
    get()._saveState();
  },

  removeFromLibrary: (bookId) => {
    const updated = get().library.filter((b) => b.id !== bookId);
    set({ library: updated });
    AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(updated)).catch(() => {});
    get()._saveState();
  },

  toggleFavorite: (bookId) => {
    const updated = get().library.map((b) =>
      b.id === bookId ? { ...b, isFavorite: !b.isFavorite } : b
    );
    set({ library: updated });
    AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(updated)).catch(() => {});
    get()._saveState();
  },

  updateProgress: (bookId, pageIndex, totalPages) => {
    const { readingProgress, recentReads } = get();
    const existing = readingProgress[bookId] || {
      highlights: [],
      notes: [],
      bookmarks: [],
    };

    const safeTotal = Math.max(1, totalPages || 1);
    const safePage = Math.min(Math.max(0, pageIndex), safeTotal - 1);
    const percent = Math.round(((safePage + 1) / safeTotal) * 100);

    const updatedProgress = {
      ...readingProgress,
      [bookId]: {
        ...existing,
        currentPage: safePage,
        totalPages: safeTotal,
        progressPercent: percent,
        lastPage: safePage + 1,           // 1-based, for restore on open
        lastReadTimestamp: new Date().toISOString(),
      },
    };

    const filteredRecents = recentReads.filter((id) => id !== bookId);
    const updatedRecents = [bookId, ...filteredRecents].slice(0, 10);

    set({
      readingProgress: updatedProgress,
      recentReads: updatedRecents,
    });
    get()._saveState();
  },

  /**
   * True cumulative WPM & persistent daily metrics tracking system.
   * - Ignores non-reading skims under 4 seconds (< 4s) to eliminate spike inflation.
   * - Caps idle page visits at 5 minutes (300s).
   * - Increments today's 'YYYY-MM-DD' dailyMetrics bucket with wordsRead, secondsRead, pagesRead, and timeOfDaySeconds.
   * - Syncs dailyTimeReadSeconds to dailyMetrics[today].secondsRead.
   */
  recordPageReadingTime: (bookId, { page, wordCount, secondsSpent }) => {
    if (!bookId || !wordCount || wordCount <= 0 || !secondsSpent) return;

    // Filter out fast skims/browsing shorter than 4 seconds
    if (secondsSpent < 4) return;

    // Cap single page idle time at 5 minutes (300 seconds)
    const validSeconds = Math.min(secondsSpent, 300);

    const today = getLocalDateString();
    const bucket = getTimeOfDayBucket();
    const { dailyMetrics, totalWpmWordsRead, totalWpmReadingSeconds, readingProgress } = get();

    // 1. Update dailyMetrics for today
    const currentDay = dailyMetrics[today] || createEmptyDailyMetric();
    const currentTimeOfDay = currentDay.timeOfDaySeconds || { morning: 0, afternoon: 0, evening: 0, night: 0 };
    const updatedTimeOfDay = {
      ...currentTimeOfDay,
      [bucket]: (currentTimeOfDay[bucket] || 0) + validSeconds,
    };

    const updatedDay = {
      ...currentDay,
      secondsRead: Math.round((currentDay.secondsRead || 0) + validSeconds),
      wordsRead: (currentDay.wordsRead || 0) + wordCount,
      pagesRead: (currentDay.pagesRead || 0) + 1,
      timeOfDaySeconds: updatedTimeOfDay,
    };

    const updatedDailyMetrics = {
      ...dailyMetrics,
      [today]: updatedDay,
    };

    // 2. Cumulative WPM calculation: words / total minutes
    const newWpmWords = (totalWpmWordsRead || 0) + wordCount;
    const newWpmSeconds = (totalWpmReadingSeconds || 0) + validSeconds;
    const computedCumulativeWpm = newWpmSeconds > 0
      ? Math.round(newWpmWords / (newWpmSeconds / 60))
      : 0;

    const existing = readingProgress[bookId] || {
      highlights: [],
      notes: [],
      bookmarks: [],
    };

    const prevMinutes = existing.totalReadMinutes || 0;
    const newMinutes = Math.round((prevMinutes + validSeconds / 60) * 10) / 10;

    const updatedProgress = {
      ...readingProgress,
      [bookId]: {
        ...existing,
        wpm: computedCumulativeWpm,
        totalReadMinutes: newMinutes,
        lastReadTimestamp: new Date().toISOString(),
      },
    };

    set({
      dailyMetrics: updatedDailyMetrics,
      dailyTimeReadSeconds: updatedDay.secondsRead,
      lastReadDate: today,
      totalWpmWordsRead: newWpmWords,
      totalWpmReadingSeconds: newWpmSeconds,
      readingProgress: updatedProgress,
    });
    get()._saveState();
  },

  recordHighlightCreated: () => {
    const today = getLocalDateString();
    const { dailyMetrics, annotationsVersion } = get();
    const currentDay = dailyMetrics[today] || createEmptyDailyMetric();
    const updatedDay = {
      ...currentDay,
      highlightsCount: (currentDay.highlightsCount || 0) + 1,
    };
    set({
      dailyMetrics: {
        ...dailyMetrics,
        [today]: updatedDay,
      },
      annotationsVersion: (annotationsVersion || 0) + 1,
    });
    get()._saveState();
  },

  recordNoteCreated: () => {
    const today = getLocalDateString();
    const { dailyMetrics, annotationsVersion } = get();
    const currentDay = dailyMetrics[today] || createEmptyDailyMetric();
    const updatedDay = {
      ...currentDay,
      notesCount: (currentDay.notesCount || 0) + 1,
    };
    set({
      dailyMetrics: {
        ...dailyMetrics,
        [today]: updatedDay,
      },
      annotationsVersion: (annotationsVersion || 0) + 1,
    });
    get()._saveState();
  },

  bumpAnnotationsVersion: () => {
    set((state) => ({ annotationsVersion: (state.annotationsVersion || 0) + 1 }));
  },

  addBookmark: (bookId, pageIndex, title = '') => {
    const { readingProgress } = get();
    const bookData = readingProgress[bookId] || { highlights: [], notes: [], bookmarks: [] };
    const bookmarks = bookData.bookmarks || [];
    if (bookmarks.some((bm) => bm.pageIndex === pageIndex)) return;

    const newBookmark = {
      id: Date.now().toString(),
      pageIndex,
      title: title || `Page ${pageIndex + 1}`,
      createdAt: new Date().toISOString(),
    };

    set({
      readingProgress: {
        ...readingProgress,
        [bookId]: {
          ...bookData,
          bookmarks: [...bookmarks, newBookmark],
        },
      },
    });
    get()._saveState();
  },

  removeBookmark: (bookId, pageIndex) => {
    const { readingProgress } = get();
    const bookData = readingProgress[bookId];
    if (!bookData) return;

    const bookmarks = (bookData.bookmarks || []).filter((bm) => bm.pageIndex !== pageIndex);
    set({
      readingProgress: {
        ...readingProgress,
        [bookId]: {
          ...bookData,
          bookmarks,
        },
      },
    });
    get()._saveState();
  },

  setTheme: (theme) => {
    set({ theme });
    get()._saveState();
  },

  setFontFamily: (fontFamily) => {
    set({ fontFamily });
    get()._saveState();
  },

  setFontSize: (fontSize) => {
    set({ fontSize: Math.max(12, Math.min(32, fontSize)) });
    get()._saveState();
  },

  setLineHeight: (lineHeight) => {
    set({ lineHeight: Math.max(1.2, Math.min(2.5, lineHeight)) });
    get()._saveState();
  },

  setMarginWidth: (marginWidth) => {
    set({ marginWidth: Math.max(10, Math.min(40, marginWidth)) });
    get()._saveState();
  },

  setSoundEnabled: (soundEnabled) => {
    set({ soundEnabled });
    get()._saveState();
  },

  setPageTurnAnimation: (pageTurnAnimation) => {
    set({ pageTurnAnimation });
    get()._saveState();
  },
}));
