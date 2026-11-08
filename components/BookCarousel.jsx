import React from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import BookCard from './BookCard';
import { ACCENT_COLOR, useAppTheme } from './ThemeContext';

/**
 * Categorized Horizontal Scroll Carousel Component.
 * Dynamically consumes primaryText / secondaryText from AppThemeContext.
 */
export default function BookCarousel({
  title = '',
  subtitle = '',
  books = [],
  readingProgress = {},
  onSelectBook,
  onSeeAll,
}) {
  const { colors } = useAppTheme();

  if (!books || books.length === 0) return null;

  return (
    <View style={styles.container}>
      {/* Section Title Header */}
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.sectionTitle, { color: colors.primaryText }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.sectionSubtitle, { color: colors.secondaryText }]}>{subtitle}</Text>
          ) : null}
        </View>

        {onSeeAll && (
          <TouchableOpacity style={styles.seeAllBtn} onPress={onSeeAll}>
            <Text style={[styles.seeAllText, { color: ACCENT_COLOR }]}>See All</Text>
            <Ionicons name="chevron-forward" size={14} color={ACCENT_COLOR} />
          </TouchableOpacity>
        )}
      </View>

      {/* Horizontal Cards Scroll View */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {books.map((book, index) => (
          <BookCard
            key={`${book.id}-${index}`}
            book={book}
            progress={readingProgress[book.id]}
            onSelectBook={onSelectBook}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  seeAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '700',
    marginRight: 2,
  },
  scrollContent: {
    paddingLeft: 20,
    paddingRight: 8,
  },
});
