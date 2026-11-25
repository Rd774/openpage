import React, { useState, useEffect, useMemo } from 'react';
import {
  StyleSheet,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';

import { useAppTheme } from '../components/ThemeContext';
import { useReaderStore } from '../store/useReaderStore';
import { getAllAnnotations } from '../services/annotationStorage';
import {
  calculatePeriodStats,
  get7DayActivityChartData,
  calculateStreak,
  calculatePeakFocusWindow,
  calculateBookEta,
  calculateAnnotationDepth,
  formatWordsCount,
  formatDuration,
  toLocalDateString,
} from '../services/metricsService';
import { FONTS, SPACING, TYPOGRAPHY } from '../constants/theme';

const PERIOD_OPTIONS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: 'This Week' },
  { id: 'month', label: 'This Month' },
];

export default function MetricsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();

  const {
    dailyMetrics,
    totalWpmWordsRead,
    totalWpmReadingSeconds,
    library,
    readingProgress,
    recentReads,
  } = useReaderStore();

  const [selectedPeriod, setSelectedPeriod] = useState('week');
  const [allAnnotationsList, setAllAnnotationsList] = useState([]);

  // Fetch real-time annotations on mount for accurate lifetime Marginalia and Density calculations
  useEffect(() => {
    let isMounted = true;
    async function loadAnnotations() {
      try {
        const all = await getAllAnnotations();
        const flatList = [];
        Object.values(all || {}).forEach((bookList) => {
          if (Array.isArray(bookList)) {
            flatList.push(...bookList);
          }
        });
        if (isMounted) {
          setAllAnnotationsList(flatList);
        }
      } catch (e) {
        console.warn('[MetricsScreen] Error loading annotations:', e);
      }
    }
    loadAnnotations();
    return () => {
      isMounted = false;
    };
  }, []);

  // ── 1. Period Aggregates (Strict sumWords / sumSeconds WPM) ─────────────────
  const periodStats = useMemo(() => {
    return calculatePeriodStats(
      dailyMetrics || {},
      selectedPeriod,
      totalWpmWordsRead || 0,
      totalWpmReadingSeconds || 0
    );
  }, [dailyMetrics, selectedPeriod, totalWpmWordsRead, totalWpmReadingSeconds]);

  // ── 2. 7-Day Activity Chart Data ───────────────────────────────────────────
  const chartData = useMemo(() => {
    return get7DayActivityChartData(dailyMetrics || {});
  }, [dailyMetrics]);

  // ── 3. Lifetime Stats ──────────────────────────────────────────────────────
  const { lifetimeWords, lifetimePages } = useMemo(() => {
    let words = 0;
    let pages = 0;
    Object.values(dailyMetrics || {}).forEach((m) => {
      if (m) {
        words += m.wordsRead || 0;
        pages += m.pagesRead || 0;
      }
    });

    const finalWords = Math.max(words, totalWpmWordsRead || 0);
    // If pages are 0 but words were read, estimate ~250 words/page
    const finalPages = pages > 0 ? pages : Math.round(finalWords / 250);

    return {
      lifetimeWords: finalWords,
      lifetimePages: Math.max(1, finalPages),
    };
  }, [dailyMetrics, totalWpmWordsRead]);

  // ── 4. Active Reading Streak (>= 5 minutes read) ───────────────────────────
  const streak = useMemo(() => {
    return calculateStreak(dailyMetrics || {}, 300);
  }, [dailyMetrics]);

  // ── 5. Peak Focus Window ───────────────────────────────────────────────────
  const peakFocus = useMemo(() => {
    return calculatePeakFocusWindow(dailyMetrics || {});
  }, [dailyMetrics]);

  // ── 6. Active Book Completion ETA ──────────────────────────────────────────
  const bookEta = useMemo(() => {
    // Find most recently active in-progress book
    let activeBook = null;
    const inProgress = (library || []).filter((b) => {
      const p = readingProgress[b.id];
      return p && p.progressPercent > 0 && p.progressPercent < 100;
    });

    if (inProgress.length > 0) {
      // Sort by lastReadTimestamp
      inProgress.sort((a, b) => {
        const timeA = new Date(readingProgress[a.id]?.lastReadTimestamp || 0).getTime();
        const timeB = new Date(readingProgress[b.id]?.lastReadTimestamp || 0).getTime();
        return timeB - timeA;
      });
      activeBook = inProgress[0];
    } else if (recentReads && recentReads.length > 0) {
      activeBook = (library || []).find((b) => b.id === recentReads[0]);
    } else if (library && library.length > 0) {
      activeBook = library[0];
    }

    if (!activeBook) return null;

    const rollingWpm = periodStats.wpm > 50 ? periodStats.wpm : 220;
    const dailyAvgMins = Math.max(15, periodStats.dailyAvgMinutes || 20);
    return calculateBookEta(activeBook, readingProgress, rollingWpm, dailyAvgMins);
  }, [library, readingProgress, recentReads, periodStats]);

  // ── 7. Annotation Depth (Marginalia Rate & Density) ─────────────────────────
  const annotationDepth = useMemo(() => {
    return calculateAnnotationDepth(allAnnotationsList, lifetimePages);
  }, [allAnnotationsList, lifetimePages]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* ── Top Header with Back Navigation & Serif Title ────────────────────── */}
      <View style={[styles.header, { paddingTop: insets.top + 8, borderBottomColor: colors.hairline }]}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => router.back()}
            activeOpacity={0.7}
            hitSlop={{ top: 14, bottom: 14, left: 14, right: 14 }}
          >
            <Ionicons name="chevron-back" size={24} color={colors.ink} />
          </TouchableOpacity>

          <View style={styles.headerTitles}>
            <Text style={[styles.screenTitle, { color: colors.ink }]} allowFontScaling={false}>
              Reading Metrics
            </Text>
            <Text style={[styles.screenSubtitle, { color: colors.secondary }]} allowFontScaling={false}>
              Quiet analytics and craft insights
            </Text>
          </View>
        </View>

        {/* ── Segmented Period Selector ─────────────────────────────────────── */}
        <View style={[styles.periodSegmentContainer, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
          {PERIOD_OPTIONS.map((opt) => {
            const isSelected = selectedPeriod === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                style={[
                  styles.periodSegmentButton,
                  isSelected && [styles.periodSegmentActive, { backgroundColor: colors.activeTint, borderColor: colors.accent }],
                ]}
                onPress={() => setSelectedPeriod(opt.id)}
                activeOpacity={0.75}
              >
                <Text
                  style={[
                    styles.periodSegmentText,
                    { color: isSelected ? colors.accent : colors.secondary },
                    isSelected && styles.periodSegmentTextActive,
                  ]}
                  allowFontScaling={false}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* ── Metrics Dashboard Scroll Content ─────────────────────────────────── */}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 48 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── CARD 1: Time Read + 7-Day Activity Chart ────────────────────────── */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
          <View style={styles.cardHeaderRow}>
            <View>
              <Text style={[styles.cardSectionLabel, { color: colors.secondary }]} allowFontScaling={false}>
                TIME READ • {selectedPeriod === 'today' ? 'TODAY' : (selectedPeriod === 'week' ? 'LAST 7 DAYS' : 'LAST 30 DAYS')}
              </Text>
              <Text style={[styles.cardLargeValue, { color: colors.ink }]} allowFontScaling={false}>
                {formatDuration(periodStats.totalSeconds)}
              </Text>
            </View>

            <View style={[styles.badgePill, { backgroundColor: colors.activeTint }]}>
              <Ionicons name="time-outline" size={14} color={colors.accent} style={{ marginRight: 4 }} />
              <Text style={[styles.badgePillText, { color: colors.accent }]} allowFontScaling={false}>
                {selectedPeriod === 'today'
                  ? 'Active today'
                  : `${periodStats.dailyAvgMinutes}m / day avg`}
              </Text>
            </View>
          </View>

          {/* 7-Day Bar Chart */}
          <View style={[styles.chartContainer, { borderTopColor: colors.hairline }]}>
            <View style={styles.chartTitleRow}>
              <Text style={[styles.chartSectionTitle, { color: colors.ink }]} allowFontScaling={false}>
                7-Day Activity
              </Text>
              <Text style={[styles.chartSectionMeta, { color: colors.secondary }]} allowFontScaling={false}>
                Daily reading consistency
              </Text>
            </View>

            <View style={styles.barsRow}>
              {chartData.days.map((item) => {
                const heightPercent = chartData.maxMinutes > 0
                  ? Math.min(100, Math.max(8, Math.round((item.minutes / chartData.maxMinutes) * 100)))
                  : 8;
                const hasReading = item.minutes > 0;

                return (
                  <View key={item.dateStr} style={styles.barColumn}>
                    {/* Minutes label above bar */}
                    <Text
                      style={[
                        styles.barMinutesText,
                        { color: item.isToday ? colors.accent : colors.secondary },
                      ]}
                      allowFontScaling={false}
                      numberOfLines={1}
                    >
                      {hasReading ? `${item.minutes}m` : '—'}
                    </Text>

                    {/* Bar track and fill */}
                    <View style={[styles.barTrack, { backgroundColor: colors.track || colors.hairline }]}>
                      <View
                        style={[
                          styles.barFill,
                          {
                            height: `${heightPercent}%`,
                            backgroundColor: item.isToday
                              ? colors.accent
                              : (hasReading ? (colors.accent + 'BB') : 'transparent'),
                          },
                        ]}
                      />
                    </View>

                    {/* Day label underneath */}
                    <Text
                      style={[
                        styles.barDayLetter,
                        { color: item.isToday ? colors.accent : colors.ink },
                        item.isToday && styles.barDayLetterToday,
                      ]}
                      allowFontScaling={false}
                    >
                      {item.dayLetter}
                    </Text>
                    <Text
                      style={[
                        styles.barDayNumber,
                        { color: item.isToday ? colors.accent : colors.secondary },
                      ]}
                      allowFontScaling={false}
                    >
                      {item.dayNumber}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>

        {/* ── CARD 2: Reading Speed (WPM) Card ─────────────────────────────────── */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
          <Text style={[styles.cardSectionLabel, { color: colors.secondary }]} allowFontScaling={false}>
            READING SPEED • CUMULATIVE METRICS
          </Text>

          <View style={styles.wpmStatsRow}>
            {/* Window WPM */}
            <View style={styles.wpmColumn}>
              <Text style={[styles.wpmValue, { color: colors.ink }]} allowFontScaling={false}>
                {periodStats.wpm > 0 ? periodStats.wpm : '—'}
              </Text>
              <Text style={[styles.wpmLabel, { color: colors.secondary }]} allowFontScaling={false}>
                WINDOW WPM
              </Text>
              <Text style={[styles.wpmDescription, { color: colors.secondary }]} allowFontScaling={false}>
                Exact cumulative words / min
              </Text>
            </View>

            {/* Vertical Hairline Divider */}
            <View style={[styles.verticalDivider, { backgroundColor: colors.hairline }]} />

            {/* Peak WPM */}
            <View style={styles.wpmColumn}>
              <Text style={[styles.wpmValue, { color: colors.ink }]} allowFontScaling={false}>
                {periodStats.peakWpm > 0 ? periodStats.peakWpm : '—'}
              </Text>
              <Text style={[styles.wpmLabel, { color: colors.secondary }]} allowFontScaling={false}>
                PEAK PACE
              </Text>
              <Text style={[styles.wpmDescription, { color: colors.secondary }]} allowFontScaling={false}>
                Fastest sustained session
              </Text>
            </View>
          </View>
        </View>

        {/* ── CARD 3: Book Completion ETA ──────────────────────────────────────── */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardSectionLabel, { color: colors.secondary }]} allowFontScaling={false}>
              ACTIVE DOCUMENT PACING
            </Text>
            {!!bookEta && (
              <Text style={[styles.etaPercentBadge, { color: colors.accent }]} allowFontScaling={false}>
                {bookEta.progressPercent}% DONE
              </Text>
            )}
          </View>

          {bookEta ? (
            <View style={styles.etaContent}>
              <Text style={[styles.etaBookTitle, { color: colors.ink }]} numberOfLines={2}>
                “{bookEta.bookTitle}”
              </Text>

              {/* Progress track */}
              <View style={[styles.etaProgressTrack, { backgroundColor: colors.track || colors.hairline }]}>
                <View
                  style={[
                    styles.etaProgressFill,
                    { width: `${Math.max(4, bookEta.progressPercent)}%`, backgroundColor: colors.accent },
                  ]}
                />
              </View>

              <View style={styles.etaMetaRow}>
                <Text style={[styles.etaMetaText, { color: colors.secondary }]} allowFontScaling={false}>
                  Page {bookEta.currentPage} of {bookEta.totalPages} • {bookEta.remainingPages} pages left
                </Text>
              </View>

              <View style={[styles.etaHighlightBox, { backgroundColor: colors.activeTint }]}>
                <Ionicons name="sparkles-outline" size={16} color={colors.accent} style={{ marginTop: 2, marginRight: 8 }} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.etaHighlightTitle, { color: colors.ink }]} allowFontScaling={false}>
                    ~{formatDuration(bookEta.remainingMinutes * 60)} remaining
                  </Text>
                  <Text style={[styles.etaHighlightSubtitle, { color: colors.secondary }]} allowFontScaling={false}>
                    Finish in ~{bookEta.estimatedDays} days at your {periodStats.dailyAvgMinutes || 20}m/day average
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.etaEmptyBox}>
              <Ionicons name="book-outline" size={24} color={colors.secondary} style={{ marginBottom: 6 }} />
              <Text style={[styles.etaEmptyText, { color: colors.secondary }]}>
                Open a document in your library to unlock page tracking and estimated finish dates.
              </Text>
            </View>
          )}
        </View>

        {/* ── SECTION 4: Writer & Deep-Reader Craft Insights (2-Column Grid) ────── */}
        <Text style={[styles.gridSectionHeader, { color: colors.secondary }]} allowFontScaling={false}>
          DEEP-READER CRAFT INSIGHTS
        </Text>

        <View style={styles.insightGrid}>
          {/* Lifetime Words */}
          <View style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
            <View style={styles.gridCardIconWrap}>
              <Ionicons name="document-text-outline" size={18} color={colors.accent} />
            </View>
            <Text style={[styles.gridCardValue, { color: colors.ink }]} allowFontScaling={false}>
              {formatWordsCount(lifetimeWords)}
            </Text>
            <Text style={[styles.gridCardLabel, { color: colors.secondary }]} allowFontScaling={false}>
              WORDS READ
            </Text>
            <Text style={[styles.gridCardMeta, { color: colors.secondary }]} allowFontScaling={false}>
              Lifetime reading volume
            </Text>
          </View>

          {/* Lifetime Pages */}
          <View style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
            <View style={styles.gridCardIconWrap}>
              <Ionicons name="layers-outline" size={18} color={colors.accent} />
            </View>
            <Text style={[styles.gridCardValue, { color: colors.ink }]} allowFontScaling={false}>
              {lifetimePages.toLocaleString()}
            </Text>
            <Text style={[styles.gridCardLabel, { color: colors.secondary }]} allowFontScaling={false}>
              PAGES READ
            </Text>
            <Text style={[styles.gridCardMeta, { color: colors.secondary }]} allowFontScaling={false}>
              Across all library titles
            </Text>
          </View>

          {/* Highlight Density */}
          <View style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
            <View style={styles.gridCardIconWrap}>
              <Ionicons name="color-wand-outline" size={18} color={colors.accent} />
            </View>
            <Text style={[styles.gridCardValue, { color: colors.ink }]} allowFontScaling={false}>
              {annotationDepth.highlightDensity}
            </Text>
            <Text style={[styles.gridCardLabel, { color: colors.secondary }]} allowFontScaling={false}>
              PER 100 PAGES
            </Text>
            <Text style={[styles.gridCardMeta, { color: colors.secondary }]} allowFontScaling={false}>
              {annotationDepth.totalHighlights} passages highlighted
            </Text>
          </View>

          {/* Marginalia Rate */}
          <View style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
            <View style={styles.gridCardIconWrap}>
              <Ionicons name="create-outline" size={18} color={colors.accent} />
            </View>
            <Text style={[styles.gridCardValue, { color: colors.ink }]} allowFontScaling={false}>
              {annotationDepth.marginaliaRate}%
            </Text>
            <Text style={[styles.gridCardLabel, { color: colors.secondary }]} allowFontScaling={false}>
              MARGINALIA RATE
            </Text>
            <Text style={[styles.gridCardMeta, { color: colors.secondary }]} allowFontScaling={false}>
              {annotationDepth.notesCount} passages with notes
            </Text>
          </View>
        </View>

        {/* ── SECTION 5: Consistency & Peak Focus Window Cards ────────────────── */}
        {/* Streak Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.hairline, marginTop: 4 }]}>
          <View style={styles.cardHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={[styles.iconCircle, { backgroundColor: colors.activeTint, marginRight: 12 }]}>
                <Ionicons name="flame" size={20} color={colors.highlight || '#D97706'} />
              </View>
              <View>
                <Text style={[styles.cardSectionLabel, { color: colors.secondary }]} allowFontScaling={false}>
                  READING RHYTHM
                </Text>
                <Text style={[styles.focusCardTitle, { color: colors.ink }]} allowFontScaling={false}>
                  {streak} {streak === 1 ? 'Day Streak' : 'Days Streak'}
                </Text>
              </View>
            </View>

            <View style={[styles.badgePill, { backgroundColor: colors.activeTint }]}>
              <Text style={[styles.badgePillText, { color: colors.accent }]} allowFontScaling={false}>
                Min. 5m / day
              </Text>
            </View>
          </View>

          <Text style={[styles.streakDescription, { color: colors.secondary }]} allowFontScaling={false}>
            {streak > 0
              ? `You've maintained your reading streak across consecutive days. Consistent daily reading preserves comprehension depth.`
              : `Read for at least 5 minutes today to start your daily reading streak.`}
          </Text>
        </View>

        {/* Peak Focus Window Card */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.hairline }]}>
          <View style={styles.cardHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <View style={[styles.iconCircle, { backgroundColor: colors.activeTint, marginRight: 12 }]}>
                <Ionicons name={peakFocus.icon || 'sunny-outline'} size={20} color={colors.accent} />
              </View>
              <View>
                <Text style={[styles.cardSectionLabel, { color: colors.secondary }]} allowFontScaling={false}>
                  PEAK FOCUS WINDOW
                </Text>
                <Text style={[styles.focusCardTitle, { color: colors.ink }]} allowFontScaling={false}>
                  {peakFocus.label} ({peakFocus.timeRange})
                </Text>
              </View>
            </View>

            {peakFocus.percent > 0 && (
              <View style={[styles.badgePill, { backgroundColor: colors.activeTint }]}>
                <Text style={[styles.badgePillText, { color: colors.accent }]} allowFontScaling={false}>
                  {peakFocus.percent}% of reading
                </Text>
              </View>
            )}
          </View>

          <Text style={[styles.streakDescription, { color: colors.secondary }]} allowFontScaling={false}>
            Your reading activity concentrates most heavily during the {peakFocus.label.toLowerCase()} hours.
          </Text>

          {/* Time of day mini-distribution breakdown */}
          <View style={[styles.timeOfDayDistribution, { borderTopColor: colors.hairline }]}>
            {[
              { id: 'morning', label: 'Morning', sub: '5–12' },
              { id: 'afternoon', label: 'Afternoon', sub: '12–17' },
              { id: 'evening', label: 'Evening', sub: '17–21' },
              { id: 'night', label: 'Night', sub: '21–5' },
            ].map((slot) => {
              const sec = peakFocus.totals?.[slot.id] || 0;
              const isDominant = peakFocus.dominantWindow === slot.id;
              return (
                <View key={slot.id} style={styles.timeSlotItem}>
                  <Text style={[styles.timeSlotLabel, { color: isDominant ? colors.accent : colors.secondary }]} allowFontScaling={false}>
                    {slot.label}
                  </Text>
                  <Text style={[styles.timeSlotDuration, { color: colors.ink }]} allowFontScaling={false}>
                    {formatDuration(sec)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  header: {
    paddingHorizontal: SPACING.sideMargin,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
    marginLeft: -4,
  },
  headerTitles: {
    flex: 1,
  },
  screenTitle: {
    ...TYPOGRAPHY.screenTitle,
    fontSize: 26,
    lineHeight: 32,
  },
  screenSubtitle: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    marginTop: 2,
  },
  periodSegmentContainer: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
  },
  periodSegmentButton: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  periodSegmentActive: {
    borderWidth: 1,
  },
  periodSegmentText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
  },
  periodSegmentTextActive: {
    fontFamily: FONTS.sansMedium,
    fontWeight: '600',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.sideMargin,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    marginBottom: 16,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardSectionLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  cardLargeValue: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 34,
    lineHeight: 40,
    marginTop: 2,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  badgePillText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '600',
  },
  chartContainer: {
    marginTop: 18,
    paddingTop: 16,
    borderTopWidth: 1,
  },
  chartTitleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  chartSectionTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 14,
    fontWeight: '600',
  },
  chartSectionMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    height: 124,
  },
  barColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
  },
  barMinutesText: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10,
    marginBottom: 6,
    textAlign: 'center',
  },
  barTrack: {
    width: 22,
    height: 72,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 6,
  },
  barDayLetter: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    marginTop: 6,
  },
  barDayLetterToday: {
    fontFamily: FONTS.sansMedium,
    fontWeight: '700',
  },
  barDayNumber: {
    fontFamily: FONTS.sansRegular,
    fontSize: 10,
    marginTop: 1,
  },
  wpmStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  wpmColumn: {
    flex: 1,
    paddingVertical: 4,
  },
  wpmValue: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 32,
    lineHeight: 38,
  },
  wpmLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  wpmDescription: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11.5,
    marginTop: 2,
    lineHeight: 15,
  },
  verticalDivider: {
    width: 1,
    height: 48,
    marginHorizontal: 16,
  },
  etaPercentBadge: {
    fontFamily: FONTS.sansMedium,
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  etaContent: {
    marginTop: 6,
  },
  etaBookTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 10,
  },
  etaProgressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 6,
  },
  etaProgressFill: {
    height: '100%',
    borderRadius: 3,
  },
  etaMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  etaMetaText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
  },
  etaHighlightBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 12,
    borderRadius: 10,
  },
  etaHighlightTitle: {
    fontFamily: FONTS.sansMedium,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 2,
  },
  etaHighlightSubtitle: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    lineHeight: 16,
  },
  etaEmptyBox: {
    alignItems: 'center',
    paddingVertical: 18,
  },
  etaEmptyText: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 20,
  },
  gridSectionHeader: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 12,
    marginTop: 6,
  },
  insightGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 14,
  },
  gridCard: {
    width: '48%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  gridCardIconWrap: {
    marginBottom: 8,
  },
  gridCardValue: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 22,
    lineHeight: 28,
  },
  gridCardLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  gridCardMeta: {
    fontFamily: FONTS.sansRegular,
    fontSize: 11,
    marginTop: 2,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focusCardTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 18,
    lineHeight: 24,
  },
  streakDescription: {
    fontFamily: FONTS.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 10,
  },
  timeOfDayDistribution: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    marginTop: 14,
    paddingTop: 12,
  },
  timeSlotItem: {
    alignItems: 'center',
  },
  timeSlotLabel: {
    fontFamily: FONTS.sansMedium,
    fontSize: 11,
    fontWeight: '600',
  },
  timeSlotDuration: {
    fontFamily: FONTS.sansRegular,
    fontSize: 12,
    marginTop: 2,
  },
});
