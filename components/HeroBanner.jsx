import React from 'react';
import {
  StyleSheet,
  View,
  Text,
  Image,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { ACCENT_COLOR, ACCENT_TEXT_COLOR } from './ThemeContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/**
 * Modern Sleek Hero Banner showcasing Top Trending Self-Help Book
 * Consumes central Emerald Green (#3B7A57) ACCENT_COLOR and white (#FFFFFF) ACCENT_TEXT_COLOR from ThemeContext.
 */
export default function HeroBanner({ book, onSelectBook }) {
  if (!book) return null;

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      style={styles.container}
      onPress={() => onSelectBook(book)}
    >
      {/* Background Image with Blur/Gradient */}
      <Image
        source={{ uri: book.coverImage || book.coverUrl }}
        style={styles.bgImage}
        blurRadius={12}
      />
      <LinearGradient
        colors={['rgba(15,15,18,0.3)', 'rgba(15,15,18,0.92)', '#0F0F12']}
        style={styles.gradientOverlay}
      />

      <View style={styles.contentRow}>
        {/* Book Cover Shadow Frame */}
        <View style={styles.coverWrapper}>
          <Image
            source={{ uri: book.coverImage || book.coverUrl }}
            style={styles.coverImage}
          />
        </View>

        {/* Text Info */}
        <View style={styles.infoWrapper}>
          <View style={styles.badgeRow}>
            <View style={styles.trendingBadge}>
              <Ionicons name="flame" size={12} color={ACCENT_COLOR} />
              <Text style={[styles.trendingText, { color: ACCENT_COLOR }]}>TRENDING #1</Text>
            </View>
            <View style={styles.ratingBadge}>
              <Ionicons name="star" size={12} color={ACCENT_COLOR} />
              <Text style={[styles.ratingText, { color: ACCENT_COLOR }]}>{book.rating || '4.9'}</Text>
            </View>
          </View>

          <Text numberOfLines={2} style={styles.title}>
            {book.title}
          </Text>
          <Text numberOfLines={1} style={styles.author}>
            by {book.author || (book.authors && book.authors[0]?.name) || 'Unknown Author'}
          </Text>

          <Text numberOfLines={2} style={styles.description}>
            {book.description}
          </Text>

          {/* Action Button */}
          <View style={[styles.actionButton, { backgroundColor: ACCENT_COLOR }]}>
            <Ionicons name="book-outline" size={16} color={ACCENT_TEXT_COLOR} />
            <Text style={[styles.actionButtonText, { color: ACCENT_TEXT_COLOR }]}>Start Reading Now</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    width: SCREEN_WIDTH - 32,
    height: 220,
    borderRadius: 20,
    overflow: 'hidden',
    alignSelf: 'center',
    marginVertical: 16,
    elevation: 8,
  },
  bgImage: {
    ...StyleSheet.absoluteFillObject,
  },
  gradientOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  contentRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
  },
  coverWrapper: {
    width: 110,
    height: 160,
    borderRadius: 12,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  coverImage: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  infoWrapper: {
    flex: 1,
    marginLeft: 16,
    justifyContent: 'center',
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    gap: 8,
  },
  trendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(59, 122, 87, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  trendingText: {
    fontSize: 10,
    fontWeight: '800',
    marginLeft: 4,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(59, 122, 87, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  ratingText: {
    fontSize: 10,
    fontWeight: '800',
    marginLeft: 3,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  author: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  description: {
    color: '#D1D5DB',
    fontSize: 11,
    lineHeight: 15,
    marginTop: 6,
    opacity: 0.9,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginTop: 12,
  },
  actionButtonText: {
    fontSize: 12,
    fontWeight: '800',
    marginLeft: 6,
  },
});
