import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatQuietDate } from '../constants/theme';

export const QUICK_NOTES_STORAGE_KEY = '@openpage_quick_notes';

/**
 * Derives a clean default title when the user leaves the Title field blank.
 * Prefers the first non-empty line of the note body (max 48 chars),
 * falling back to the current Quiet Paper date.
 */
export function resolveQuickNoteTitle(rawTitle = '', rawBody = '') {
  const trimmedTitle = (rawTitle || '').trim();
  if (trimmedTitle.length > 0) {
    return trimmedTitle;
  }

  const trimmedBody = (rawBody || '').trim();
  if (trimmedBody.length > 0) {
    const firstLine = trimmedBody.split(/\r?\n/).find((line) => line.trim().length > 0) || '';
    const cleaned = firstLine.trim();
    if (cleaned.length > 48) {
      return `${cleaned.slice(0, 45).trimEnd()}…`;
    }
    if (cleaned.length > 0) {
      return cleaned;
    }
  }

  return `Quick Note · ${formatQuietDate(new Date().toISOString())}`;
}

/**
 * Retrieves all saved standalone Quick Notes sorted newest first.
 * @returns {Promise<Array>}
 */
export async function getAllQuickNotes() {
  try {
    const raw = await AsyncStorage.getItem(QUICK_NOTES_STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(list)) return [];
    return [...list].sort(
      (a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0)
    );
  } catch (err) {
    console.warn('[quickNoteStorage] getAllQuickNotes error:', err?.message || err);
    return [];
  }
}

/**
 * Creates and persists a new Quick Note with an explicit user-entered title or fallback.
 * @param {{ title?: string, body?: string }} param0
 * @returns {Promise<object>}
 */
export async function addQuickNote({ title = '', body = '' }) {
  const trimmedTitle = (title || '').trim();
  const trimmedBody = (body || '').trim();

  if (!trimmedTitle && !trimmedBody) {
    throw new Error('A title or note body is required.');
  }

  const now = new Date().toISOString();
  const resolvedTitle = resolveQuickNoteTitle(trimmedTitle, trimmedBody);

  const newNote = {
    id: `qn_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    type: 'quickNote',
    title: resolvedTitle,
    body: trimmedBody,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const existing = await getAllQuickNotes();
    const updated = [newNote, ...existing];
    await AsyncStorage.setItem(QUICK_NOTES_STORAGE_KEY, JSON.stringify(updated));
    return newNote;
  } catch (err) {
    console.warn('[quickNoteStorage] addQuickNote error:', err?.message || err);
    throw err;
  }
}

/**
 * Updates an existing Quick Note's title and/or body.
 * @param {string} noteId
 * @param {{ title?: string, body?: string }} updates
 * @returns {Promise<object|null>}
 */
export async function updateQuickNote(noteId, { title, body }) {
  if (!noteId) return null;

  try {
    const existing = await getAllQuickNotes();
    let updatedItem = null;

    const updatedList = existing.map((item) => {
      if (item.id === noteId) {
        const nextBody = body !== undefined ? body.trim() : item.body;
        const nextTitle =
          title !== undefined ? resolveQuickNoteTitle(title, nextBody) : item.title;
        updatedItem = {
          ...item,
          title: nextTitle,
          body: nextBody,
          updatedAt: new Date().toISOString(),
        };
        return updatedItem;
      }
      return item;
    });

    if (updatedItem) {
      await AsyncStorage.setItem(QUICK_NOTES_STORAGE_KEY, JSON.stringify(updatedList));
    }

    return updatedItem;
  } catch (err) {
    console.warn('[quickNoteStorage] updateQuickNote error:', err?.message || err);
    return null;
  }
}

/**
 * Permanently removes a Quick Note from persistent storage.
 * @param {string} noteId
 * @returns {Promise<boolean>}
 */
export async function deleteQuickNote(noteId) {
  if (!noteId) return false;

  try {
    const existing = await getAllQuickNotes();
    const filtered = existing.filter((item) => item.id !== noteId);
    await AsyncStorage.setItem(QUICK_NOTES_STORAGE_KEY, JSON.stringify(filtered));
    return true;
  } catch (err) {
    console.warn('[quickNoteStorage] deleteQuickNote error:', err?.message || err);
    return false;
  }
}
