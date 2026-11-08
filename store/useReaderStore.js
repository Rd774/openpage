import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@openpage_reader_store_v1';
const LIBRARY_KEY = '@openpage_library';
const ANALYTICS_KEY = '@openpage_analytics';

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
      if (storedJson) {
        const parsed = JSON.parse(storedJson);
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
          isHydrated: true,
        });
      } else {
        set({
          library: libraryList,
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
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      await AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(state.library));

      // Persist real-time analytics to dedicated key (@openpage_analytics)
      const allProg = Object.values(state.readingProgress);
      const totalMinutes = allProg.reduce((acc, p) => acc + (p.totalReadMinutes || 0), 0);
      const validWpms = allProg.map((p) => p.wpm).filter((w) => w && w > 0);
      const avgWpm = validWpms.length > 0 ? Math.round(validWpms.reduce((a, b) => a + b, 0) / validWpms.length) : 0;

      const analytics = {
        totalItems: state.library.length,
        totalReadMinutes: Math.round(totalMinutes * 10) / 10,
        wpm: avgWpm,
        lastUpdated: new Date().toISOString(),
      };
      AsyncStorage.setItem(ANALYTICS_KEY, JSON.stringify(analytics)).catch(() => {});
    } catch (e) {
      console.error('Failed to persist OpenPage store:', e);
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

    // Track cumulative reading minutes and dynamic Words Per Minute (WPM)
    const now = Date.now();
    const lastTs = existing._lastEventMs || now;
    const deltaSec = Math.max(0, Math.min((now - lastTs) / 1000, 180)); // cap at 180s per turn
    const prevMinutes = existing.totalReadMinutes || 0;
    const addedMinutes = deltaSec >= 3 ? deltaSec / 60 : 0;
    const newMinutes = prevMinutes + addedMinutes;

    // Calculate dynamic reading speed (Words per Page / Time Delta)
    const WORDS_PER_PAGE = 250;
    const pageDelta = Math.abs(safePage - (existing.currentPage ?? safePage));
    let calculatedWpm = existing.wpm || 0;
    if (pageDelta > 0 && deltaSec >= 5 && deltaSec <= 300) {
      const timeDeltaMinutes = deltaSec / 60;
      const rawWpm = Math.round((pageDelta * WORDS_PER_PAGE) / timeDeltaMinutes);
      if (rawWpm >= 50 && rawWpm <= 1200) {
        calculatedWpm = existing.wpm ? Math.round(existing.wpm * 0.65 + rawWpm * 0.35) : rawWpm;
      }
    }

    const updatedProgress = {
      ...readingProgress,
      [bookId]: {
        ...existing,
        currentPage: safePage,
        totalPages: safeTotal,
        progressPercent: percent,
        lastPage: safePage + 1,           // 1-based, for restore on open
        totalReadMinutes: newMinutes,
        wpm: calculatedWpm,
        lastReadTimestamp: new Date().toISOString(),
        _lastEventMs: now,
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
