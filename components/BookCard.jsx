import React from 'react';
import { StyleSheet, View, Text, Image, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ACCENT_COLOR, useAppTheme } from './ThemeContext';

/**
 * Glassmorphic Book Card Component for Carousels & Grid lists.
 * Dynamically consumes cardBg / primaryText / secondaryText from AppThemeContext.
 */
export default function BookCard({ book, progress = null, onSelectBook }) {
  const { colors } = useAppTheme();

  if (!book) return null;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={styles.card}
      onPress={() => onSelectBook(book)}
    >
      <View style={[styles.coverContainer, { backgroundColor: colors.cardBg }]}>
        <Image
          source={{ uri: book.coverImage || book.coverUrl }}
          style={styles.coverImage}
        />

        {/* Rating overlay badge */}
        <View style={styles.ratingBadge}>
          <Ionicons name="star" size={10} color={ACCENT_COLOR} />
          <Text style={styles.ratingText}>{book.rating || '4.8'}</Text>
        </View>

        {/* Progress bar if reading progress exists */}
        {progress && progress.progressPercent > 0 && (
          <View style={styles.progressContainer}>
            <View
              style={[
                styles.progressBarFill,
                { width: `${progress.progressPercent}%`, backgroundColor: ACCENT_COLOR },
              ]}
            />
          </View>
        )}
      </View>

      <Text numberOfLines={2} ellipsizeMode="tail" style={[styles.title, { color: colors.primaryText }]}>
        {book.title}
      </Text>
      <Text numberOfLines={1} style={[styles.author, { color: colors.secondaryText }]}>
        {book.author || (book.authors && book.authors[0]?.name) || 'Unknown Author'}
      </Text>

      {progress ? (
        <Text style={[styles.progressText, { color: ACCENT_COLOR }]}>
          {progress.progressPercent}% completed
        </Text>
      ) : (
        <Text style={[styles.readTimeText, { color: colors.tertiaryText }]}>
          {book.readTime || '3 hrs'}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 125,
    marginRight: 14,
  },
  coverContainer: {
    width: 125,
    height: 180,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 8,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  coverImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  ratingBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ratingText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
    marginLeft: 2,
  },
  progressContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
  },
  progressBarFill: {
    height: '100%',
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  author: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  progressText: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 4,
  },
  readTimeText: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 4,
  },
});
