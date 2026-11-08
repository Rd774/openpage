import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ACCENT_COLOR, ACCENT_TEXT_COLOR, useAppTheme } from './ThemeContext';

const FILTER_TYPES = [
  { id: 'all',      label: 'All' },
  { id: 'title',    label: 'Title' },
  { id: 'author',   label: 'Author' },
  { id: 'category', label: 'Category' },
];

/**
 * Integrated Search Bar Header with Filter Chips.
 * Dynamically consumes inputBg, border, text colors from AppThemeContext.
 */
export default function SearchHeader({
  searchQuery = '',
  onChangeSearchQuery = () => {},
  activeFilter = 'all',
  onSelectFilter = () => {},
  onClear = () => {},
}) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.container}>
      {/* Search Input Box */}
      <View
        style={[
          styles.searchBox,
          { backgroundColor: colors.inputBg, borderColor: colors.border },
        ]}
      >
        <Ionicons name="search" size={20} color={colors.secondaryText} />
        <TextInput
          style={[styles.input, { color: colors.primaryText }]}
          placeholder="Search self-help books, authors, topics..."
          placeholderTextColor={colors.tertiaryText}
          value={searchQuery}
          onChangeText={onChangeSearchQuery}
        />

        {searchQuery.length > 0 && (
          <TouchableOpacity onPress={onClear} style={styles.clearBtn}>
            <Ionicons name="close-circle" size={18} color={colors.secondaryText} />
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Chips Horizontal Scroll */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterScroll}
      >
        {FILTER_TYPES.map((filter) => {
          const isSelected = activeFilter === filter.id;
          return (
            <TouchableOpacity
              key={filter.id}
              style={[
                styles.chip,
                { backgroundColor: colors.chipUnselected, borderColor: colors.border },
                isSelected && { backgroundColor: ACCENT_COLOR, borderColor: ACCENT_COLOR },
              ]}
              onPress={() => onSelectFilter(filter.id)}
            >
              <Text
                style={[
                  styles.chipText,
                  { color: colors.secondaryText },
                  isSelected && { color: ACCENT_TEXT_COLOR },
                ]}
              >
                {filter.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    marginLeft: 10,
  },
  clearBtn: {
    padding: 4,
  },
  filterScroll: {
    flexDirection: 'row',
    marginTop: 12,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
