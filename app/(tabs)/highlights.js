import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';

import { useAppTheme } from '../../components/ThemeContext';
import { useReaderStore } from '../../store/useReaderStore';
import { getAllAnnotations, deleteAnnotation } from '../../services/annotationStorage';
import { getAllQuickNotes, updateQuickNote, deleteQuickNote } from '../../services/quickNoteStorage';
import { getLocalLibrary } from '../../services/libraryStorage';
import { SHAPES, SHADOWS, FONTS, TYPOGRAPHY, formatQuietDate } from '../../constants/theme';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'books', label: 'Books' },
  { id: 'quickNotes', label: 'Quick Notes' },
];

/**
 * Resolves the exact human-readable title of a book for a highlight group.
 * Never falls back to the generic word "Document".
 */
function resolveBookTitle(bookId, items, mergedLibrary) {
  const matchedBook = mergedLibrary.find((b) => String(b.id) === String(bookId));
  if (matchedBook?.title && matchedBook.title.trim() && matchedBook.title.trim() !== 'Document') {
    return matchedBook.title.trim();
  }

  const savedTitle = (items || []).find(
    (ann) => ann?.bookTitle && ann.bookTitle.trim() && ann.bookTitle.trim() !== 'Document'
  )?.bookTitle;
  if (savedTitle) {
    return savedTitle.trim();
  }

  if (matchedBook?.fileName) {
    const cleaned = matchedBook.fileName
      .replace(/\.(epub|pdf|txt)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    if (cleaned) return cleaned;
  }

  return 'Saved Book';
}

export default function HighlightsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();

  const { library, annotationsVersion, bumpAnnotationsVersion } = useReaderStore();

  const [activeFilter, setActiveFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [rawAnnotationsByBook, setRawAnnotationsByBook] = useState({});
  const [quickNotes, setQuickNotes] = useState([]);
  const [storedLibraryFallback, setStoredLibraryFallback] = useState([]);

  // Quick Note View / Edit Modal state
  const [selectedNote, setSelectedNote] = useState(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editBody, setEditBody] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Clean confirmation alert modal state ("Delete Highlight?" / "Delete Note?")
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState(null);

  const loadAllData = useCallback(async () => {
    try {
      const [annMap, qNotes, diskLib] = await Promise.all([
        getAllAnnotations(),
        getAllQuickNotes(),
        getLocalLibrary(),
      ]);
      setRawAnnotationsByBook(annMap || {});
      setQuickNotes(Array.isArray(qNotes) ? qNotes : []);
      setStoredLibraryFallback(Array.isArray(diskLib) ? diskLib : []);
    } catch (err) {
      console.warn('[HighlightsScreen] Error loading highlights & notes:', err?.message || err);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAllData();
    }, [loadAllData])
  );

  useEffect(() => {
    loadAllData();
  }, [annotationsVersion, library, loadAllData]);

  // Merge store library and disk library so book titles always resolve accurately
  const mergedLibrary = useMemo(() => {
    const byId = new Map();
    (storedLibraryFallback || []).forEach((b) => {
      if (b?.id) byId.set(String(b.id), b);
    });
    (library || []).forEach((b) => {
      if (b?.id) byId.set(String(b.id), b);
    });
    return Array.from(byId.values());
  }, [library, storedLibraryFallback]);

  // Group book highlights cleanly by bookId with exact book titles
  const bookGroups = useMemo(() => {
    const groups = [];
    Object.entries(rawAnnotationsByBook || {}).forEach(([bookId, annList]) => {
      if (!Array.isArray(annList) || annList.length === 0) return;

      const sortedItems = [...annList].sort(
        (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
      );

      groups.push({
        bookId,
        bookTitle: resolveBookTitle(bookId, sortedItems, mergedLibrary),
        latestDate: sortedItems[0]?.createdAt || 0,
        items: sortedItems.map((ann) => ({
          ...ann,
          bookId,
          page: ann.page || ann.chapterIndex || 1,
        })),
      });
    });

    groups.sort((a, b) => new Date(b.latestDate || 0) - new Date(a.latestDate || 0));
    return groups;
  }, [rawAnnotationsByBook, mergedLibrary]);

  const totalHighlightsCount = useMemo(
    () => bookGroups.reduce((acc, g) => acc + g.items.length, 0),
    [bookGroups]
  );

  const totalCombinedCount = totalHighlightsCount + quickNotes.length;

  const showQuickNotesSection =
    (activeFilter === 'all' || activeFilter === 'quickNotes') && quickNotes.length > 0;
  const showBooksSection =
    (activeFilter === 'all' || activeFilter === 'books') && bookGroups.length > 0;

  // Navigation to Reader with blue word-bounded blink
  const handleSelectHighlight = (item) => {
    const targetPage = item.page || item.chapterIndex || 1;
    router.push({
      pathname: `/reader/${item.bookId}`,
      params: {
        page: String(targetPage),
        flashHighlightId: String(item.id),
      },
    });
  };

  // Open Quick Note view/edit modal
  const handleOpenQuickNote = (note) => {
    setSelectedNote(note);
    setEditTitle(note.title || '');
    setEditBody(note.body || '');
    setEditModalVisible(true);
  };

  const handleSaveQuickNoteEdit = async () => {
    if (!selectedNote || savingEdit) return;
    if (!editTitle.trim() && !editBody.trim()) {
      Alert.alert('Empty Note', 'Please enter a title or note body.');
      return;
    }

    setSavingEdit(true);
    try {
      const updated = await updateQuickNote(selectedNote.id, {
        title: editTitle,
        body: editBody,
      });
      if (updated) {
        setQuickNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        bumpAnnotationsVersion?.();
      }
      setEditModalVisible(false);
      setSelectedNote(null);
    } catch (err) {
      Alert.alert('Update Error', err?.message || 'Could not update note.');
    } finally {
      setSavingEdit(false);
    }
  };

  // Prompt confirmation before permanent deletion
  const promptDeleteHighlight = (item, useHaptic = false) => {
    if (useHaptic) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    setConfirmDeleteTarget({
      kind: 'highlight',
      id: item.id,
      bookId: item.bookId,
      preview: item.text ? `“${item.text}”` : 'This highlight and any attached note.',
    });
  };

  const promptDeleteQuickNote = (note, useHaptic = false) => {
    if (useHaptic) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    setConfirmDeleteTarget({
      kind: 'note',
      id: note.id,
      preview: note.title || 'This quick note.',
    });
  };

  const handleConfirmDelete = async () => {
    const target = confirmDeleteTarget;
    if (!target) return;
    setConfirmDeleteTarget(null);

    try {
      if (target.kind === 'highlight') {
        await deleteAnnotation(target.bookId, target.id);
        setRawAnnotationsByBook((prev) => {
          const updated = { ...prev };
          if (Array.isArray(updated[target.bookId])) {
            updated[target.bookId] = updated[target.bookId].filter((i) => i.id !== target.id);
          }
          return updated;
        });
      } else {
        await deleteQuickNote(target.id);
        setQuickNotes((prev) => prev.filter((n) => n.id !== target.id));
        if (selectedNote?.id === target.id) {
          setEditModalVisible(false);
          setSelectedNote(null);
        }
      }
      bumpAnnotationsVersion?.();
    } catch (err) {
      console.warn('[HighlightsScreen] Delete error:', err?.message || err);
    }
  };

  const contrastOnAccent = isDark ? '#121110' : '#FFFFFF';
  const scrollBottomClearance = Math.max(insets.bottom, 16) + 120;

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.background }]}>
      {/* ── Top Header: Serif Title + Total Count Badge ─────────────────────── */}
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <Text style={[styles.screenTitle, { color: colors.ink }]} allowFontScaling={false}>
            Highlights
          </Text>
          {totalCombinedCount > 0 && (
            <View style={[styles.totalBadge, { backgroundColor: colors.activeTint }]}>
              <Text style={[styles.totalBadgeText, { color: colors.accent }]} allowFontScaling={false}>
                {totalCombinedCount}
              </Text>
            </View>
          )}
        </View>

        {/* Filter Pills: All | Books | Quick Notes */}
        <View style={styles.filterPillsRow}>
          {FILTER_OPTIONS.map((opt) => {
            const isSelected = activeFilter === opt.id;
            const pillCount =
              opt.id === 'all'
                ? totalCombinedCount
                : opt.id === 'books'
                ? totalHighlightsCount
                : quickNotes.length;

            return (
              <TouchableOpacity
                key={opt.id}
                onPress={() => setActiveFilter(opt.id)}
                activeOpacity={0.75}
                style={[
                  styles.filterPill,
                  {
                    backgroundColor: isSelected ? colors.activeTint : colors.surface,
                    borderColor: isSelected ? colors.accent : colors.hairline,
                  },
                ]}
              >
                <Text
                  numberOfLines={1}
                  ellipsizeMode="clip"
                  allowFontScaling={false}
                  style={[
                    styles.filterPillText,
                    {
                      color: isSelected ? colors.accent : colors.secondary,
                      fontFamily: isSelected ? FONTS.sansMedium : FONTS.sansRegular,
                      includeFontPadding: false,
                      flexShrink: 0,
                      letterSpacing: 0,
                    },
                  ]}
                >
                  {opt.label}
                  {pillCount > 0 ? ` (${pillCount})` : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* ── Full-Screen Scrollable Content ─────────────────────────────────── */}
      {loading ? (
        <View style={styles.centerState}>
          <ActivityIndicator size="small" color={colors.accent} />
        </View>
      ) : (
        <ScrollView
          style={styles.scrollView}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: scrollBottomClearance },
          ]}
        >
          {/* Empty State */}
          {!showQuickNotesSection && !showBooksSection ? (
            <View style={styles.emptyState}>
              <View style={[styles.emptyIconCircle, { backgroundColor: colors.activeTint }]}>
                <Ionicons
                  name={activeFilter === 'quickNotes' ? 'create-outline' : 'bookmark-outline'}
                  size={28}
                  color={colors.accent}
                />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.ink }]}>
                {activeFilter === 'quickNotes'
                  ? 'No quick notes yet'
                  : activeFilter === 'books'
                  ? 'No book highlights yet'
                  : 'No highlights or notes yet'}
              </Text>
              <Text style={[styles.emptySubtitle, { color: colors.secondary }]}>
                {activeFilter === 'quickNotes'
                  ? 'Tap the center + button at the bottom and choose Quick Note to capture a thought.'
                  : 'Highlight passages while reading any book, or tap + to add a Quick Note.'}
              </Text>
            </View>
          ) : (
            <>
              {/* ── Section: Quick Notes ──────────────────────────────────────── */}
              {showQuickNotesSection && (
                <View style={styles.sectionBlock}>
                  {activeFilter === 'all' && (
                    <Text style={[styles.sectionHeaderLabel, { color: colors.secondary }]} allowFontScaling={false}>
                      QUICK NOTES
                    </Text>
                  )}

                  {quickNotes.map((note) => {
                    const dateStr = formatQuietDate(note.updatedAt || note.createdAt);
                    return (
                      <TouchableOpacity
                        key={note.id}
                        activeOpacity={0.78}
                        onPress={() => handleOpenQuickNote(note)}
                        onLongPress={() => promptDeleteQuickNote(note, true)}
                        delayLongPress={450}
                        style={[
                          styles.quickNoteCard,
                          {
                            backgroundColor: colors.surface,
                            borderColor: colors.hairline,
                          },
                        ]}
                      >
                        {/* Top row: Quick Note badge + Date + Delete icon */}
                        <View style={styles.quickNoteTopRow}>
                          <View style={styles.quickNoteMetaLeft}>
                            <View style={[styles.quickNoteBadge, { backgroundColor: colors.activeTint }]}>
                              <Ionicons
                                name="create-outline"
                                size={12}
                                color={colors.accent}
                                style={{ marginRight: 4 }}
                              />
                              <Text
                                numberOfLines={1}
                                ellipsizeMode="clip"
                                allowFontScaling={false}
                                style={[
                                  styles.quickNoteBadgeText,
                                  {
                                    color: colors.accent,
                                    includeFontPadding: false,
                                    flexShrink: 0,
                                    letterSpacing: 0,
                                  },
                                ]}
                              >
                                Quick Note
                              </Text>
                            </View>
                            {!!dateStr && (
                              <Text style={[styles.metaDateText, { color: colors.secondary }]}>
                                {dateStr}
                              </Text>
                            )}
                          </View>

                          <TouchableOpacity
                            onPress={() => promptDeleteQuickNote(note, false)}
                            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                            activeOpacity={0.6}
                            accessibilityLabel="Delete note"
                          >
                            <Ionicons name="trash-outline" size={16} color={colors.secondary} />
                          </TouchableOpacity>
                        </View>

                        {/* Exact Custom User Title */}
                        <Text style={[styles.quickNoteTitle, { color: colors.ink }]} numberOfLines={2}>
                          {note.title}
                        </Text>

                        {/* Note Body Preview */}
                        {!!note.body && (
                          <Text style={[styles.quickNoteBody, { color: colors.secondary }]} numberOfLines={4}>
                            {note.body}
                          </Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}

              {/* ── Section: Highlights Grouped by Book ───────────────────────── */}
              {showBooksSection && (
                <View style={styles.sectionBlock}>
                  {activeFilter === 'all' && showQuickNotesSection && (
                    <Text style={[styles.sectionHeaderLabel, { color: colors.secondary }]} allowFontScaling={false}>
                      BOOK HIGHLIGHTS
                    </Text>
                  )}

                  {bookGroups.map((group) => (
                    <View
                      key={group.bookId}
                      style={[
                        styles.bookCard,
                        {
                          backgroundColor: colors.surface,
                          borderColor: colors.hairline,
                        },
                      ]}
                    >
                      {/* Book Header with exact Book Title */}
                      <View style={[styles.bookCardHeader, { borderBottomColor: colors.hairline }]}>
                        <View style={styles.bookHeaderTitleWrap}>
                          <Ionicons
                            name="book-outline"
                            size={16}
                            color={colors.accent}
                            style={{ marginRight: 8 }}
                          />
                          <Text style={[styles.bookHeaderTitle, { color: colors.ink }]} numberOfLines={2}>
                            {group.bookTitle}
                          </Text>
                        </View>

                        <View style={[styles.bookCountBadge, { backgroundColor: colors.activeTint }]}>
                          <Text style={[styles.bookCountBadgeText, { color: colors.accent }]}>
                            {group.items.length} {group.items.length === 1 ? 'highlight' : 'highlights'}
                          </Text>
                        </View>
                      </View>

                      {/* Highlight Rows */}
                      {group.items.map((item, idx) => {
                        const isLast = idx === group.items.length - 1;
                        const dateStr = formatQuietDate(item.createdAt);
                        return (
                          <TouchableOpacity
                            key={item.id}
                            activeOpacity={0.75}
                            onPress={() => handleSelectHighlight(item)}
                            onLongPress={() => promptDeleteHighlight(item, true)}
                            delayLongPress={450}
                            style={[
                              styles.highlightRow,
                              !isLast && [styles.highlightRowDivider, { borderBottomColor: colors.hairline }],
                            ]}
                          >
                            {/* Meta Header Row + Trash button */}
                            <View style={styles.highlightMetaRow}>
                              <Text style={[styles.highlightMetaText, { color: colors.secondary }]}>
                                Page {item.page}{dateStr ? ` • ${dateStr}` : ''}
                              </Text>

                              <TouchableOpacity
                                onPress={() => promptDeleteHighlight(item, false)}
                                hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                                activeOpacity={0.6}
                                accessibilityLabel="Delete highlight"
                              >
                                <Ionicons name="trash-outline" size={16} color={colors.secondary} />
                              </TouchableOpacity>
                            </View>

                            {/* Quoted passage (NO stretched vertical line) */}
                            <Text style={[styles.highlightQuote, { color: colors.ink }]}>
                              “{item.text}”
                            </Text>

                            {/* User Note if present */}
                            {!!item.note && (
                              <View style={[styles.highlightNoteBox, { backgroundColor: colors.activeTint }]}>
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
                </View>
              )}
            </>
          )}
        </ScrollView>
      )}

      {/* ══ VIEW / EDIT QUICK NOTE MODAL ═══════════════════════════════════════ */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditModalVisible(false)}
          />
          <View
            style={[
              styles.editSheet,
              SHADOWS.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.hairline,
                paddingBottom: Math.max(insets.bottom, 16) + 20,
              },
            ]}
          >
            <View style={[styles.sheetHandle, { backgroundColor: colors.hairline }]} />

            <View style={styles.editHeaderRow}>
              <View style={[styles.quickNoteBadge, { backgroundColor: colors.activeTint }]}>
                <Ionicons name="create-outline" size={13} color={colors.accent} style={{ marginRight: 5 }} />
                <Text style={[styles.quickNoteBadgeText, { color: colors.accent }]}>
                  Quick Note
                </Text>
              </View>

              {!!selectedNote && (
                <TouchableOpacity
                  onPress={() => promptDeleteQuickNote(selectedNote, false)}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.65}
                  style={styles.modalDeleteIconBtn}
                >
                  <Ionicons name="trash-outline" size={19} color="#DC2626" />
                </TouchableOpacity>
              )}
            </View>

            <Text style={[styles.fieldLabel, { color: colors.secondary }]}>TITLE</Text>
            <TextInput
              style={[
                styles.titleInput,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.hairline,
                  color: colors.ink,
                },
              ]}
              placeholder="Note title"
              placeholderTextColor={colors.secondary}
              value={editTitle}
              onChangeText={setEditTitle}
              maxLength={120}
            />

            <Text style={[styles.fieldLabel, { color: colors.secondary, marginTop: 12 }]}>
              NOTE BODY
            </Text>
            <TextInput
              style={[
                styles.bodyInput,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.hairline,
                  color: colors.ink,
                },
              ]}
              placeholder="Write your thought..."
              placeholderTextColor={colors.secondary}
              multiline
              textAlignVertical="top"
              value={editBody}
              onChangeText={setEditBody}
            />

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.redCancelBtn}
                onPress={() => setEditModalVisible(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.redBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.accentSaveBtn, { backgroundColor: colors.accent }]}
                onPress={handleSaveQuickNoteEdit}
                disabled={savingEdit}
                activeOpacity={0.85}
              >
                {savingEdit ? (
                  <ActivityIndicator size="small" color={contrastOnAccent} />
                ) : (
                  <>
                    <Ionicons name="checkmark" size={18} color={contrastOnAccent} />
                    <Text style={[styles.accentSaveBtnText, { color: contrastOnAccent }]}>
                      Save
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ══ CONFIRM DELETE ALERT MODAL ═════════════════════════════════════════ */}
      <Modal
        visible={!!confirmDeleteTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmDeleteTarget(null)}
      >
        <View style={styles.confirmOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setConfirmDeleteTarget(null)}
          />
          <View
            style={[
              styles.confirmCard,
              SHADOWS.sheet,
              {
                backgroundColor: colors.surface,
                borderColor: colors.hairline,
              },
            ]}
          >
            <Text style={[styles.confirmTitle, { color: colors.ink }]}>
              {confirmDeleteTarget?.kind === 'note' ? 'Delete Note?' : 'Delete Highlight?'}
            </Text>
            <Text style={[styles.confirmMessage, { color: colors.secondary }]} numberOfLines={3}>
              {confirmDeleteTarget?.preview}
            </Text>
            <Text style={[styles.confirmSubtext, { color: colors.secondary }]}>
              This action cannot be undone.
            </Text>

            <View style={styles.confirmButtonsRow}>
              <TouchableOpacity
                style={[
                  styles.confirmCancelBtn,
                  { borderColor: colors.hairline, backgroundColor: colors.background },
                ]}
                onPress={() => setConfirmDeleteTarget(null)}
                activeOpacity={0.75}
              >
                <Text style={[styles.confirmCancelText, { color: colors.ink }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.confirmDeleteBtn}
                onPress={handleConfirmDelete}
                activeOpacity={0.85}
              >
                <Text style={styles.confirmDeleteText}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  screenTitle: {
    ...TYPOGRAPHY.screenTitle,
  },
  totalBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  totalBadgeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 13,
    fontWeight: '600',
  },
  filterPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  filterPill: {
    flexShrink: 0,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 13,
    includeFontPadding: false,
    flexShrink: 0,
    letterSpacing: 0,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 72,
    paddingHorizontal: 28,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 20,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: FONTS.sansRegular,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  sectionBlock: {
    marginBottom: 8,
  },
  sectionHeaderLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginBottom: 10,
    marginLeft: 2,
  },
  quickNoteCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 12,
  },
  quickNoteTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  quickNoteMetaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quickNoteBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 10,
  },
  quickNoteBadgeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '600',
  },
  metaDateText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
  },
  quickNoteTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 18,
    lineHeight: 24,
    marginBottom: 6,
  },
  quickNoteBody: {
    fontFamily: FONTS.sansRegular,
    fontSize: 14.5,
    lineHeight: 21,
  },
  bookCard: {
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
  },
  bookCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    gap: 10,
  },
  bookHeaderTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  bookHeaderTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 17,
    lineHeight: 22,
    flex: 1,
  },
  bookCountBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    flexShrink: 0,
  },
  bookCountBadgeText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '600',
  },
  highlightRow: {
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  highlightRowDivider: {
    borderBottomWidth: 1,
  },
  highlightMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 7,
  },
  highlightMetaText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
  },
  highlightQuote: {
    ...TYPOGRAPHY.quote,
    lineHeight: 23,
  },
  highlightNoteBox: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  highlightNoteText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13.5,
    lineHeight: 19,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  editSheet: {
    borderTopLeftRadius: SHAPES.sheetTopRadius,
    borderTopRightRadius: SHAPES.sheetTopRadius,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  editHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  modalDeleteIconBtn: {
    padding: 4,
  },
  fieldLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.8,
    marginBottom: 6,
  },
  titleInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: FONTS.serifSemiBold,
    fontSize: 16,
  },
  bodyInput: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: FONTS.sansRegular,
    fontSize: 15,
    lineHeight: 22,
    minHeight: 130,
    marginBottom: 18,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  redCancelBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  redBtnText: {
    color: '#FFFFFF',
    fontFamily: FONTS.sansMedium,
    fontWeight: '600',
    fontSize: 15,
  },
  accentSaveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 12,
    gap: 6,
  },
  accentSaveBtnText: {
    fontFamily: FONTS.sansMedium,
    fontWeight: '700',
    fontSize: 15,
  },
  confirmOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  confirmTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
  },
  confirmMessage: {
    fontFamily: FONTS.serifItalic,
    fontSize: 14.5,
    lineHeight: 20,
    marginBottom: 6,
  },
  confirmSubtext: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12.5,
    marginBottom: 20,
  },
  confirmButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  confirmCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 14.5,
    fontWeight: '600',
  },
  confirmDeleteBtn: {
    flex: 1,
    backgroundColor: '#DC2626',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDeleteText: {
    color: '#FFFFFF',
    fontFamily: FONTS.sansMedium,
    fontSize: 14.5,
    fontWeight: '700',
  },
});
