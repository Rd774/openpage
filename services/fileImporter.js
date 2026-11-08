import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { STORAGE_KEYS } from './libraryStorage';

/**
 * Persistent storage directory for user-imported books:
 * FileSystem.documentDirectory + 'books/'
 */
const BOOKS_DIR = FileSystem.documentDirectory + 'books/';

/**
 * Formats byte size into human readable string (e.g. "1.4 MB", "420 KB")
 */
export function formatFileSize(bytes) {
  if (!bytes || isNaN(bytes) || bytes <= 0) return '0 KB';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

/**
 * Ensures the 'books/' directory exists in persistent document storage.
 */
async function ensureBooksDir() {
  const info = await FileSystem.getInfoAsync(BOOKS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(BOOKS_DIR, { intermediates: true });
  }
}

/**
 * Builds a library book object with metadata from picked file.
 */
function buildBookObject({ name, uri, size, mimeType }) {
  const ext = (name.split('.').pop() || 'doc').toLowerCase();
  const rawTitle = name.replace(/\.(epub|pdf|txt)$/i, '');
  const title = rawTitle.replace(/[-_]+/g, ' ').trim() || name;

  const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

  return {
    id,
    title,
    fileName: name,
    author: 'Local Document',
    fileUri: uri,
    localPath: uri,
    fileSize: size || 0,
    fileSizeFormatted: formatFileSize(size || 0),
    fileType: ext, // 'epub' | 'pdf' | 'txt'
    mimeType: mimeType || (ext === 'epub' ? 'application/epub+zip' : ext === 'pdf' ? 'application/pdf' : 'text/plain'),
    isLocalFile: true,
    isFavorite: false,
    dateAdded: new Date().toISOString(),
    dateImported: new Date().toISOString(),
  };
}

/**
 * Opens DocumentPicker with types: ['application/epub+zip', 'application/pdf', 'text/plain'].
 * Copies selected file to FileSystem.documentDirectory + 'books/' using expo-file-system/legacy.
 * Persists the book entry to AsyncStorage under '@openpage_library'.
 *
 * @param {Function} onProgress Optional callback(statusString)
 * @returns {Promise<object|null>} The newly created and saved book object, or null if cancelled.
 */
export async function pickAndImportBook(onProgress = () => {}) {
  try {
    // 1. Open native document picker
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/epub+zip', 'application/pdf', 'text/plain'],
      copyToCacheDirectory: false,
      multiple: false,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }

    const asset = result.assets[0];
    const { name, uri, mimeType, size: assetSize } = asset;

    onProgress('Preparing books storage...');
    await ensureBooksDir();

    // 2. Build safe destination in FileSystem.documentDirectory + 'books/'
    const safeName = `${Date.now()}_${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const destUri = BOOKS_DIR + safeName;

    onProgress('Copying file to local storage...');
    await FileSystem.copyAsync({
      from: uri,
      to: destUri,
    });

    // 3. Inspect copied file size if not provided by picker
    let finalSize = assetSize || 0;
    const destInfo = await FileSystem.getInfoAsync(destUri);
    if (destInfo.exists && destInfo.size) {
      finalSize = destInfo.size;
    }

    onProgress('Registering book...');
    const book = buildBookObject({
      name,
      uri: destUri,
      size: finalSize,
      mimeType,
    });

    // 4. Save to @openpage_library in AsyncStorage
    const existingRaw = await AsyncStorage.getItem(STORAGE_KEYS.LIBRARY);
    const existingList = existingRaw ? JSON.parse(existingRaw) : [];
    const updatedList = [book, ...existingList];
    await AsyncStorage.setItem(STORAGE_KEYS.LIBRARY, JSON.stringify(updatedList));

    onProgress('Done');
    return book;
  } catch (err) {
    console.error('[fileImporter] Error importing document:', err);
    throw err;
  }
}

/**
 * Deletes an imported local file from persistent 'books/' storage.
 */
export async function deleteImportedFile(fileUri) {
  try {
    if (!fileUri) return;
    const info = await FileSystem.getInfoAsync(fileUri);
    if (info.exists) {
      await FileSystem.deleteAsync(fileUri, { idempotent: true });
    }
  } catch (err) {
    console.warn('[fileImporter] Error deleting file:', err.message);
  }
}
