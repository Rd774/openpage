import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';

export const STORAGE_KEYS = {
  READER_STORE: '@openpage_reader_store_v1',
  LIBRARY: '@openpage_library',
  PROGRESS: '@openpage_local_progress',
  RECENT_READS: '@openpage_local_recent_reads',
};

/**
 * Pure Local Library Storage Service
 * All library items, metadata, and reading progress are stored strictly
 * on-device via AsyncStorage (@openpage_library) and expo-file-system/legacy.
 */

export async function getLocalLibrary() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.LIBRARY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.warn('[libraryStorage] getLocalLibrary error:', e.message);
    return [];
  }
}

export async function saveLocalLibrary(books = []) {
  try {
    await AsyncStorage.setItem(STORAGE_KEYS.LIBRARY, JSON.stringify(books));
  } catch (e) {
    console.warn('[libraryStorage] saveLocalLibrary error:', e.message);
  }
}

export async function getBookById(id) {
  if (!id) return null;
  try {
    const library = await getLocalLibrary();
    return library.find((b) => b.id === id) || null;
  } catch (e) {
    console.warn(`[libraryStorage] getBookById(${id}) error:`, e.message);
    return null;
  }
}

export async function addBookToLocalLibrary(book) {
  if (!book || !book.id) return [];
  try {
    const library = await getLocalLibrary();
    const existingIndex = library.findIndex((b) => b.id === book.id);
    let updated;
    if (existingIndex >= 0) {
      updated = [...library];
      updated[existingIndex] = { ...updated[existingIndex], ...book };
    } else {
      updated = [
        {
          ...book,
          dateAdded: book.dateAdded || new Date().toISOString(),
          isLocalFile: true,
        },
        ...library,
      ];
    }
    await saveLocalLibrary(updated);
    return updated;
  } catch (e) {
    console.warn('[libraryStorage] addBookToLocalLibrary error:', e.message);
    return [];
  }
}

/**
 * Updates a book record with a generated cover thumbnail data URI / path.
 */
export async function updateBookThumbnail(bookId, thumbnailUri) {
  if (!bookId || !thumbnailUri) return null;
  try {
    const library = await getLocalLibrary();
    const updated = library.map((b) =>
      b.id === bookId
        ? {
            ...b,
            cover: thumbnailUri,
            thumbnail: thumbnailUri,
            coverImage: thumbnailUri,
          }
        : b
    );
    await saveLocalLibrary(updated);
    return updated;
  } catch (e) {
    console.warn('[libraryStorage] updateBookThumbnail error:', e.message);
    return null;
  }
}

/**
 * Removes a book from @openpage_library.
 * Note: Per specifications, deleting a book does NOT purge its annotations
 * from @openpage_annotations.
 */
export async function removeBookFromLocalLibrary(bookId) {
  if (!bookId) return [];
  try {
    const library = await getLocalLibrary();
    const targetBook = library.find((b) => b.id === bookId);
    if (targetBook) {
      await deleteBookFilesLocally(targetBook);
    }
    const updated = library.filter((b) => b.id !== bookId);
    await saveLocalLibrary(updated);
    return updated;
  } catch (e) {
    console.warn('[libraryStorage] removeBookFromLocalLibrary error:', e.message);
    return [];
  }
}

export async function getLocalProgress() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEYS.PROGRESS);
    return raw ? JSON.parse(raw) : {};
  } catch (e) {
    console.warn('[libraryStorage] getLocalProgress error:', e.message);
    return {};
  }
}

export async function saveBookProgressLocally(bookId, progressData) {
  try {
    const current = await getLocalProgress();
    const updated = {
      ...current,
      [bookId]: {
        ...(current[bookId] || {}),
        ...progressData,
        lastReadTimestamp: new Date().toISOString(),
      },
    };
    await AsyncStorage.setItem(STORAGE_KEYS.PROGRESS, JSON.stringify(updated));
    return updated;
  } catch (e) {
    console.warn('[libraryStorage] saveBookProgressLocally error:', e.message);
    return null;
  }
}

export async function deleteBookFilesLocally(book) {
  if (!book) return;
  try {
    const paths = [book.fileUri, book.localPath, book.localEpubPath].filter(Boolean);
    for (const p of paths) {
      if (typeof p === 'string') {
        const info = await FileSystem.getInfoAsync(p);
        if (info.exists) {
          await FileSystem.deleteAsync(p, { idempotent: true });
        }
      }
    }
  } catch (e) {
    console.warn('[libraryStorage] deleteBookFilesLocally error:', e.message);
  }
}
