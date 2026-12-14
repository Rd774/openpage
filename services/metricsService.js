/**
 * metricsService.js
 * Centralized analytics, aggregations, and craft insight calculations
 * for OpenPage's Quiet Paper metrics dashboard.
 */

export function toLocalDateString(date = new Date()) {
  return date.toLocaleDateString('en-CA'); // 'YYYY-MM-DD'
}

/**
 * Returns past `daysCount` date strings in chronological order up to `referenceDate`.
 * e.g. for 7 days ending today: [6 days ago, ..., today]
 */
export function getPastDateStrings(daysCount = 7, referenceDate = new Date()) {
  const dates = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() - i);
    dates.push(toLocalDateString(d));
  }
  return dates;
}

/**
 * Returns date keys for the requested period.
 * @param {'today' | 'week' | 'month'} period
 */
export function getPeriodDates(period = 'week', referenceDate = new Date()) {
  if (period === 'today') {
    return [toLocalDateString(referenceDate)];
  }
  if (period === 'month') {
    return getPastDateStrings(30, referenceDate);
  }
  // Default to 'week' (7 days)
  return getPastDateStrings(7, referenceDate);
}

/**
 * Calculates aggregate stats for a selected period.
 * Strict WPM: computed as sumWords / (sumSeconds / 60) across the window (never average of averages).
 */
export function calculatePeriodStats(dailyMetrics = {}, period = 'week', allTimeWords = 0, allTimeSeconds = 0) {
  const dates = getPeriodDates(period);
  let totalSeconds = 0;
  let totalWords = 0;
  let totalPages = 0;
  let totalHighlights = 0;
  let totalNotes = 0;

  dates.forEach((d) => {
    const m = dailyMetrics[d];
    if (m) {
      totalSeconds += m.secondsRead || 0;
      totalWords += m.wordsRead || 0;
      totalPages += m.pagesRead || 0;
      totalHighlights += m.highlightsCount || 0;
      totalNotes += m.notesCount || 0;
    }
  });

  const periodMinutes = Math.round(totalSeconds / 60);

  // Strict cumulative WPM for this window
  let wpm = 0;
  if (totalSeconds >= 10 && totalWords > 0) {
    wpm = Math.round(totalWords / (totalSeconds / 60));
  } else if (allTimeSeconds >= 10 && allTimeWords > 0) {
    wpm = Math.round(allTimeWords / (allTimeSeconds / 60));
  }

  // Daily average minutes
  const dayDivisor = period === 'today' ? 1 : (period === 'week' ? 7 : 30);
  const dailyAvgMinutes = Math.round((totalSeconds / dayDivisor) / 60);

  // Peak WPM: highest single day WPM with >= 60s read and <= 800 WPM
  let peakWpm = 0;
  Object.values(dailyMetrics).forEach((m) => {
    if (m && m.secondsRead >= 60 && m.wordsRead > 0) {
      const dayWpm = Math.round(m.wordsRead / (m.secondsRead / 60));
      if (dayWpm >= 50 && dayWpm <= 800 && dayWpm > peakWpm) {
        peakWpm = dayWpm;
      }
    }
  });
  if (peakWpm === 0 && wpm > 0) {
    peakWpm = wpm;
  }

  return {
    totalSeconds,
    totalMinutes: periodMinutes,
    totalWords,
    totalPages,
    totalHighlights,
    totalNotes,
    wpm,
    dailyAvgMinutes,
    peakWpm,
  };
}

/**
 * 7-Day Activity Chart Data (chronological last 7 days ending today)
 */
export function get7DayActivityChartData(dailyMetrics = {}, referenceDate = new Date()) {
  const dates = getPastDateStrings(7, referenceDate);
  const todayStr = toLocalDateString(referenceDate);
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  let maxMinutes = 0;
  const days = dates.map((dStr) => {
    const d = new Date(dStr + 'T12:00:00');
    const m = dailyMetrics[dStr];
    const sec = m?.secondsRead || 0;
    const mins = Math.round(sec / 60);
    if (mins > maxMinutes) maxMinutes = mins;

    return {
      dateStr: dStr,
      dayLabel: dayNames[d.getDay()],
      dayLetter: dayNames[d.getDay()][0],
      dayNumber: d.getDate(),
      seconds: sec,
      minutes: mins,
      isToday: dStr === todayStr,
    };
  });

  return {
    days,
    maxMinutes: Math.max(30, maxMinutes),
  };
}

/**
 * Active reading streak: consecutive calendar days with >= 5 minutes (300 seconds) read.
 * Checks backwards starting from today (or yesterday if today is not yet >= 5m).
 */
export function calculateStreak(dailyMetrics = {}, minSeconds = 300, referenceDate = new Date()) {
  const todayStr = toLocalDateString(referenceDate);
  const todayEntry = dailyMetrics[todayStr];
  const todayMet = (todayEntry?.secondsRead || 0) >= minSeconds;

  let streak = 0;
  let checkDate = new Date(referenceDate);

  if (todayMet) {
    streak = 1;
    checkDate.setDate(checkDate.getDate() - 1);
  } else {
    // Check if yesterday qualifies so streak isn't prematurely broken during the morning
    checkDate.setDate(checkDate.getDate() - 1);
    const yesterdayStr = toLocalDateString(checkDate);
    const yestEntry = dailyMetrics[yesterdayStr];
    if ((yestEntry?.secondsRead || 0) >= minSeconds) {
      streak = 1;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      return 0;
    }
  }

  // Count backwards day by day
  while (true) {
    const dStr = toLocalDateString(checkDate);
    const entry = dailyMetrics[dStr];
    if (entry && (entry.secondsRead || 0) >= minSeconds) {
      streak++;
      checkDate.setDate(checkDate.getDate() - 1);
    } else {
      break;
    }
  }

  return streak;
}

/**
 * Calculates peak focus window across historical reading sessions.
 * Buckets:
 *   morning:   5am - 12pm
 *   afternoon: 12pm - 5pm
 *   evening:   5pm - 9pm
 *   night:     9pm - 5am
 */
export function calculatePeakFocusWindow(dailyMetrics = {}) {
  const totals = {
    morning: 0,
    afternoon: 0,
    evening: 0,
    night: 0,
  };

  Object.values(dailyMetrics).forEach((entry) => {
    if (entry && entry.timeOfDaySeconds) {
      totals.morning += entry.timeOfDaySeconds.morning || 0;
      totals.afternoon += entry.timeOfDaySeconds.afternoon || 0;
      totals.evening += entry.timeOfDaySeconds.evening || 0;
      totals.night += entry.timeOfDaySeconds.night || 0;
    }
  });

  const sum = totals.morning + totals.afternoon + totals.evening + totals.night;
  let dominant = 'evening';
  let maxSec = totals.evening;

  ['morning', 'afternoon', 'evening', 'night'].forEach((k) => {
    if (totals[k] > maxSec) {
      maxSec = totals[k];
      dominant = k;
    }
  });

  const percent = sum > 0 ? Math.round((maxSec / sum) * 100) : 0;

  const WINDOW_DETAILS = {
    morning: {
      label: 'Morning',
      timeRange: '5 AM – 12 PM',
      icon: 'sunny-outline',
    },
    afternoon: {
      label: 'Afternoon',
      timeRange: '12 PM – 5 PM',
      icon: 'partly-sunny-outline',
    },
    evening: {
      label: 'Evening',
      timeRange: '5 PM – 9 PM',
      icon: 'cloudy-night-outline',
    },
    night: {
      label: 'Night',
      timeRange: '9 PM – 5 AM',
      icon: 'moon-outline',
    },
  };

  return {
    dominantWindow: dominant,
    label: WINDOW_DETAILS[dominant].label,
    timeRange: WINDOW_DETAILS[dominant].timeRange,
    icon: WINDOW_DETAILS[dominant].icon,
    percent,
    totals,
  };
}

/**
 * Calculates book completion ETA for the user's active book.
 */
export function calculateBookEta(activeBook, readingProgress = {}, userWpm = 220, dailyMinutes = 20) {
  if (!activeBook) return null;

  const prog = readingProgress[activeBook.id];
  const totalPages = Math.max(1, activeBook.pageCount || prog?.totalPages || 200);
  const currentPage = (prog?.currentPage || 0) + 1;
  const remainingPages = Math.max(0, totalPages - currentPage);
  const progressPercent = Math.min(100, Math.round((currentPage / totalPages) * 100));

  // Estimate ~250 words per page
  const remainingWords = remainingPages * 250;
  const effectiveWpm = Math.max(100, Math.min(600, userWpm || 220));
  const remainingMinutes = Math.round(remainingWords / effectiveWpm);

  const effectiveDailyMinutes = Math.max(10, dailyMinutes || 20);
  const estimatedDays = Math.max(1, Math.ceil(remainingMinutes / effectiveDailyMinutes));

  return {
    bookTitle: (activeBook.title && activeBook.title !== 'Document') ? activeBook.title : 'Saved Book',
    currentPage,
    totalPages,
    remainingPages,
    remainingWords,
    remainingMinutes,
    estimatedDays,
    progressPercent,
  };
}

/**
 * Calculates highlight density and marginalia rate.
 */
export function calculateAnnotationDepth(allAnnotations = [], totalPagesRead = 1) {
  const totalHighlights = allAnnotations.length;
  const notesCount = allAnnotations.filter((a) => !!a.note && a.note.trim().length > 0).length;

  const safePages = Math.max(1, totalPagesRead);
  const highlightDensity = ((totalHighlights / safePages) * 100).toFixed(1);
  const marginaliaRate = totalHighlights > 0 ? Math.round((notesCount / totalHighlights) * 100) : 0;

  return {
    totalHighlights,
    notesCount,
    highlightDensity,
    marginaliaRate,
  };
}

/**
 * Cleanly formats large word counts (e.g. 14,285 -> "14,285", 142850 -> "142.9k")
 */
export function formatWordsCount(count = 0) {
  const num = Math.round(count || 0);
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'm';
  }
  if (num >= 100000) {
    return (num / 1000).toFixed(1) + 'k';
  }
  return num.toLocaleString('en-US');
}

/**
 * Formats duration in seconds to "Xm" or "Xh Ym".
 */
export function formatDuration(seconds = 0) {
  const totalMinutes = Math.round((seconds || 0) / 60);
  if (totalMinutes < 1 && seconds > 0) {
    return '< 1m';
  }
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours}h ${mins}m` : `${hours}h`;
}
