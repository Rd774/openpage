import AsyncStorage from '@react-native-async-storage/async-storage';

export const ANNOTATIONS_STORAGE_KEY = '@openpage_annotations';

/**
 * Standalone storage service for book annotations (highlights & notes).
 * Keys annotations by bookId so that deleting a book from @openpage_library
 * does NOT purge or affect stored annotations in @openpage_annotations.
 */

/**
 * Returns all stored annotations dictionary { [bookId]: Annotation[] }.
 * @returns {Promise<Record<string, Array>>}
 */
export async function getAllAnnotations() {
  try {
    const raw = await AsyncStorage.getItem(ANNOTATIONS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) {
    console.warn('[annotationStorage] getAllAnnotations error:', err.message);
    return {};
  }
}

/**
 * Retrieves all highlights and comments attached to a specific book.
 * Stores and returns an unlimited number of highlights per book without caps or pagination limits.
 * @param {string} bookId
 * @returns {Promise<Array>}
 */
export async function getAnnotationsForBook(bookId) {
  if (!bookId) return [];
  try {
    const all = await getAllAnnotations();
    const list = Array.isArray(all[bookId]) ? all[bookId] : [];
    // Ensure all highlights are returned without any limit or slice restriction
    return list;
  } catch (err) {
    console.warn(`[annotationStorage] getAnnotationsForBook(${bookId}) error:`, err.message);
    return [];
  }
}

/**
 * Adds a new highlight or note for a specific book.
 * @param {string} bookId
 * @param {object} param1 { text, note, color, chapterIndex, coords, page, bookTitle }
 * @returns {Promise<object>} The newly created annotation object
 */
export async function addAnnotation(bookId, { text, note = '', color = '#ffe06680', chapterIndex = 0, coords = null, page = null, bookTitle = '' }) {
  if (!bookId || !text) throw new Error('bookId and selected text are required to add an annotation');

  try {
    const all = await getAllAnnotations();
    const bookList = Array.isArray(all[bookId]) ? all[bookId] : [];

    const newAnnotation = {
      id: `ann_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      bookId,
      bookTitle: (bookTitle || '').trim(),
      text: text.trim(),
      note: (note || '').trim(),
      color: color || '#ffe06680',
      chapterIndex: Number(chapterIndex) || 0,
      page: page !== null && page !== undefined ? Number(page) : (Number(chapterIndex) || 1),
      coords: coords || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    all[bookId] = [newAnnotation, ...bookList];
    await AsyncStorage.setItem(ANNOTATIONS_STORAGE_KEY, JSON.stringify(all));

    return newAnnotation;
  } catch (err) {
    console.warn('[annotationStorage] addAnnotation error:', err.message);
    throw err;
  }
}

/**
 * Updates an existing annotation (e.g. modifying attached note or text).
 * @param {string} bookId
 * @param {string} annotationId
 * @param {object} updates { note, text, color }
 * @returns {Promise<object|null>}
 */
export async function updateAnnotation(bookId, annotationId, updates = {}) {
  if (!bookId || !annotationId) return null;

  try {
    const all = await getAllAnnotations();
    const bookList = Array.isArray(all[bookId]) ? all[bookId] : [];

    let updatedItem = null;
    const updatedList = bookList.map((item) => {
      if (item.id === annotationId) {
        updatedItem = {
          ...item,
          ...updates,
          note: updates.note !== undefined ? updates.note.trim() : item.note,
          updatedAt: new Date().toISOString(),
        };
        return updatedItem;
      }
      return item;
    });

    if (updatedItem) {
      all[bookId] = updatedList;
      await AsyncStorage.setItem(ANNOTATIONS_STORAGE_KEY, JSON.stringify(all));
    }

    return updatedItem;
  } catch (err) {
    console.warn('[annotationStorage] updateAnnotation error:', err.message);
    return null;
  }
}

/**
 * Deletes an annotation from a book's collection.
 * @param {string} bookId
 * @param {string} annotationId
 * @returns {Promise<boolean>}
 */
export async function deleteAnnotation(bookId, annotationId) {
  if (!bookId || !annotationId) return false;

  try {
    const all = await getAllAnnotations();
    const bookList = Array.isArray(all[bookId]) ? all[bookId] : [];
    all[bookId] = bookList.filter((item) => item.id !== annotationId);

    await AsyncStorage.setItem(ANNOTATIONS_STORAGE_KEY, JSON.stringify(all));
    return true;
  } catch (err) {
    console.warn('[annotationStorage] deleteAnnotation error:', err.message);
    return false;
  }
}
