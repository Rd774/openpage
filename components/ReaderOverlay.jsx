import React, { useState } from 'react';
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Modal,
  ScrollView,
  TextInput,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { READER_THEMES, useTheme } from './ThemeContext';

/**
 * E-Reader Interactive Controls Overlay & Settings Modals
 */
export default function ReaderOverlay({
  visible = false,
  bookTitle = '',
  currentPage = 0,
  totalPages = 1,
  chapters = [],
  bookmarks = [],
  highlights = [],
  themeKey = 'sepia',
  fontFamily = 'serif',
  fontSize = 18,
  lineHeight = 1.6,
  marginWidth = 20,
  soundEnabled = true,
  onClose = () => {},
  onPageSelect = () => {},
  onToggleBookmark = () => {},
  onSelectTheme = () => {},
  onSelectFontFamily = () => {},
  onChangeFontSize = () => {},
  onChangeLineHeight = () => {},
  onChangeMarginWidth = () => {},
  onToggleSound = () => {},
  onAddNote = () => {},
  onBack = () => {},
}) {
  const activeTheme = useTheme();

  // Active modal tabs: 'none' | 'toc' | 'typography' | 'search' | 'notes'
  const [activeModal, setActiveModal] = useState('none');
  const [searchQuery, setSearchQuery] = useState('');
  const [newNoteText, setNewNoteText] = useState('');

  if (!visible) return null;

  const isCurrentPageBookmarked = bookmarks.some((bm) => bm.pageIndex === currentPage);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Top Header Bar */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: activeTheme.overlayBg, borderBottomColor: activeTheme.border },
        ]}
      >
        <TouchableOpacity style={styles.iconBtn} onPress={onBack}>
          <Ionicons name="chevron-back" size={24} color={activeTheme.text} />
        </TouchableOpacity>

        <Text
          numberOfLines={1}
          style={[styles.topTitle, { color: activeTheme.heading }]}
        >
          {bookTitle}
        </Text>

        <View style={styles.topActions}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => setActiveModal('toc')}
          >
            <Ionicons name="list" size={22} color={activeTheme.text} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.iconBtn} onPress={onToggleBookmark}>
            <Ionicons
              name={isCurrentPageBookmarked ? 'bookmark' : 'bookmark-outline'}
              size={22}
              color={isCurrentPageBookmarked ? activeTheme.accent : activeTheme.text}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom Control Bar */}
      <View
        style={[
          styles.bottomBar,
          { backgroundColor: activeTheme.overlayBg, borderTopColor: activeTheme.border },
        ]}
      >
        {/* Page progress bar indicator */}
        <View style={styles.progressContainer}>
          <Text style={[styles.progressLabel, { color: activeTheme.secondaryText }]}>
            Page {currentPage + 1} of {totalPages}
          </Text>
          <View style={[styles.trackBg, { backgroundColor: activeTheme.border }]}>
            <View
              style={[
                styles.trackFill,
                {
                  width: `${Math.round(((currentPage + 1) / totalPages) * 100)}%`,
                  backgroundColor: activeTheme.accent,
                },
              ]}
            />
          </View>
        </View>

        {/* Quick Actions Row */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => setActiveModal('typography')}
          >
            <Ionicons name="text-outline" size={22} color={activeTheme.text} />
            <Text style={[styles.actionText, { color: activeTheme.text }]}>Font</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => setActiveModal('search')}
          >
            <Ionicons name="search-outline" size={22} color={activeTheme.text} />
            <Text style={[styles.actionText, { color: activeTheme.text }]}>Search</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => setActiveModal('notes')}
          >
            <Ionicons name="journal-outline" size={22} color={activeTheme.text} />
            <Text style={[styles.actionText, { color: activeTheme.text }]}>Notes ({bookmarks.length})</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.actionBtn} onPress={onToggleSound}>
            <Ionicons
              name={soundEnabled ? 'volume-high-outline' : 'volume-mute-outline'}
              size={22}
              color={activeTheme.text}
            />
            <Text style={[styles.actionText, { color: activeTheme.text }]}>Sound</Text>
          </TouchableOpacity>
        </View>

        {/* Quick Theme Switcher Pills */}
        <View style={styles.themeRow}>
          {Object.values(READER_THEMES).map((t) => {
            const isSelected = t.id === themeKey;
            return (
              <TouchableOpacity
                key={t.id}
                style={[
                  styles.themePill,
                  { backgroundColor: t.background, borderColor: isSelected ? t.accent : t.border },
                ]}
                onPress={() => onSelectTheme(t.id)}
              >
                <View style={[styles.themeDot, { backgroundColor: t.accent }]} />
                <Text style={[styles.themePillText, { color: t.text }]}>{t.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* --- TABLE OF CONTENTS MODAL --- */}
      <Modal
        visible={activeModal === 'toc'}
        animationType="slide"
        transparent
        onRequestClose={() => setActiveModal('none')}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: activeTheme.cardBg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: activeTheme.heading }]}>
                Table of Contents
              </Text>
              <TouchableOpacity onPress={() => setActiveModal('none')}>
                <Ionicons name="close" size={24} color={activeTheme.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380 }}>
              {chapters.map((chap, idx) => (
                <TouchableOpacity
                  key={idx}
                  style={[
                    styles.chapItem,
                    { borderBottomColor: activeTheme.border },
                  ]}
                  onPress={() => {
                    onPageSelect(chap.startPageIndex || idx * 3);
                    setActiveModal('none');
                  }}
                >
                  <Text style={[styles.chapTitle, { color: activeTheme.text }]}>
                    {chap.title}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={activeTheme.secondaryText} />
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* --- TYPOGRAPHY & FONT SETTINGS MODAL --- */}
      <Modal
        visible={activeModal === 'typography'}
        animationType="slide"
        transparent
        onRequestClose={() => setActiveModal('none')}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: activeTheme.cardBg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: activeTheme.heading }]}>
                Reader Typography
              </Text>
              <TouchableOpacity onPress={() => setActiveModal('none')}>
                <Ionicons name="close" size={24} color={activeTheme.text} />
              </TouchableOpacity>
            </View>

            {/* Font Family Selector */}
            <Text style={[styles.settingLabel, { color: activeTheme.secondaryText }]}>Font Family</Text>
            <View style={styles.chipRow}>
              {['serif', 'sans-serif', 'Georgia', 'monospace'].map((family) => (
                <TouchableOpacity
                  key={family}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: fontFamily === family ? activeTheme.accent : activeTheme.background,
                      borderColor: activeTheme.border,
                    },
                  ]}
                  onPress={() => onSelectFontFamily(family)}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: fontFamily === family ? '#FFF' : activeTheme.text },
                    ]}
                  >
                    {family}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Font Size Adjuster */}
            <Text style={[styles.settingLabel, { color: activeTheme.secondaryText, marginTop: 16 }]}>
              Font Size ({fontSize}px)
            </Text>
            <View style={styles.sliderRow}>
              <TouchableOpacity
                style={styles.adjustBtn}
                onPress={() => onChangeFontSize(fontSize - 1)}
              >
                <Text style={[styles.adjustBtnText, { color: activeTheme.text }]}>A-</Text>
              </TouchableOpacity>

              <Text style={[styles.valueDisplay, { color: activeTheme.heading }]}>{fontSize}</Text>

              <TouchableOpacity
                style={styles.adjustBtn}
                onPress={() => onChangeFontSize(fontSize + 1)}
              >
                <Text style={[styles.adjustBtnText, { color: activeTheme.text }]}>A+</Text>
              </TouchableOpacity>
            </View>

            {/* Line Height Adjuster */}
            <Text style={[styles.settingLabel, { color: activeTheme.secondaryText, marginTop: 16 }]}>
              Line Spacing ({lineHeight.toFixed(1)})
            </Text>
            <View style={styles.sliderRow}>
              <TouchableOpacity
                style={styles.adjustBtn}
                onPress={() => onChangeLineHeight(lineHeight - 0.1)}
              >
                <Ionicons name="remove" size={20} color={activeTheme.text} />
              </TouchableOpacity>

              <Text style={[styles.valueDisplay, { color: activeTheme.heading }]}>
                {lineHeight.toFixed(1)}
              </Text>

              <TouchableOpacity
                style={styles.adjustBtn}
                onPress={() => onChangeLineHeight(lineHeight + 0.1)}
              >
                <Ionicons name="add" size={20} color={activeTheme.text} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- IN-BOOK TEXT SEARCH MODAL --- */}
      <Modal
        visible={activeModal === 'search'}
        animationType="slide"
        transparent
        onRequestClose={() => setActiveModal('none')}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: activeTheme.cardBg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: activeTheme.heading }]}>Search Book</Text>
              <TouchableOpacity onPress={() => setActiveModal('none')}>
                <Ionicons name="close" size={24} color={activeTheme.text} />
              </TouchableOpacity>
            </View>

            <View style={[styles.searchInputRow, { backgroundColor: activeTheme.background }]}>
              <Ionicons name="search" size={18} color={activeTheme.secondaryText} />
              <TextInput
                style={[styles.searchInput, { color: activeTheme.text }]}
                placeholder="Find word or phrase..."
                placeholderTextColor={activeTheme.secondaryText}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* --- NOTES & BOOKMARKS MODAL --- */}
      <Modal
        visible={activeModal === 'notes'}
        animationType="slide"
        transparent
        onRequestClose={() => setActiveModal('none')}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: activeTheme.cardBg }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: activeTheme.heading }]}>
                Bookmarks & Notes
              </Text>
              <TouchableOpacity onPress={() => setActiveModal('none')}>
                <Ionicons name="close" size={24} color={activeTheme.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 300 }}>
              {bookmarks.length === 0 ? (
                <Text style={[styles.emptyText, { color: activeTheme.secondaryText }]}>
                  No saved bookmarks for this book yet. Tap the bookmark icon to save current page.
                </Text>
              ) : (
                bookmarks.map((bm) => (
                  <TouchableOpacity
                    key={bm.id}
                    style={[styles.bookmarkRow, { borderBottomColor: activeTheme.border }]}
                    onPress={() => {
                      onPageSelect(bm.pageIndex);
                      setActiveModal('none');
                    }}
                  >
                    <Ionicons name="bookmark" size={18} color={activeTheme.accent} />
                    <Text style={[styles.bookmarkTitle, { color: activeTheme.text }]}>
                      Page {bm.pageIndex + 1}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    height: 64,
    paddingTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    elevation: 8,
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
    textAlign: 'center',
    marginHorizontal: 12,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBtn: {
    padding: 8,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
    borderTopWidth: 1,
    elevation: 12,
  },
  progressContainer: {
    marginBottom: 16,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
    textAlign: 'center',
  },
  trackBg: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 16,
  },
  actionBtn: {
    alignItems: 'center',
  },
  actionText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 4,
  },
  themeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  themePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  themeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  themePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  chapItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  chapTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  settingLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sliderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  adjustBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(150,150,150,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  valueDisplay: {
    fontSize: 18,
    fontWeight: '700',
  },
  searchInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    marginTop: 8,
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    fontSize: 15,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    marginVertical: 20,
  },
  bookmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  bookmarkTitle: {
    fontSize: 14,
    fontWeight: '600',
    marginLeft: 10,
  },
});
