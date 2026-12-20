import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { getDaysOfWeek, formatDateKey, getDayLabel, isFutureDate, isToday, canLogMeal } from '@/utils/mealDates';
import type { WeekDaySummary, AdherenceStatus } from '@/hooks/useMealTracking';

interface DaySelectorProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  weekOffset: number;
  onWeekChange: (offset: number) => void;
  weekSummary?: WeekDaySummary[];
}

// Dot colours follow the signal rule: mint = on target, amber = over, neutral = logged but under/close
const statusColor = (status: AdherenceStatus, colors: ReturnType<typeof useColors>): string =>
  status === 'on-target' ? colors.success
    : status === 'over' ? colors.warning
    : status === 'no-data' ? 'transparent'
    : colors.textTertiary;

/** What the dot means, for VoiceOver (the dot itself is colour only). */
export const statusWords = (status: AdherenceStatus): string | null =>
  status === 'on-target' ? 'on target'
    : status === 'over' ? 'over target'
    : status === 'close' ? 'close to target'
    : status === 'off-target' ? 'under target'
    : null;

export function DaySelector({
  selectedDate,
  onSelectDate,
  weekOffset,
  onWeekChange,
  weekSummary,
}: DaySelectorProps) {
  const colors = useColors();
  const days = getDaysOfWeek(weekOffset);
  const selectedKey = formatDateKey(selectedDate);
  const nextWeekHasLoggableDay = getDaysOfWeek(weekOffset + 1).some(canLogMeal);

  const handleDayPress = (date: Date) => {
    if (isFutureDate(date)) return;
    haptics.tap();
    onSelectDate(date);
  };

  const summaryMap = new Map(weekSummary?.map(s => [s.date, s]));

  return (
    <View style={styles.container}>
      <View style={styles.weekNav}>
        <Pressable testID="week-prev" onPress={() => { haptics.tap(); onWeekChange(weekOffset - 1); }} accessibilityLabel="Previous week" accessibilityRole="button" style={({ pressed }) => [styles.navButton, pressed && { opacity: 0.5 }]}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>

        <View style={styles.daysRow}>
          {days.map((date, i) => {
            const key = formatDateKey(date);
            const isSelected = key === selectedKey;
            const future = isFutureDate(date);
            const today = isToday(date);
            const summary = summaryMap.get(key);
            const dotColor = summary?.mealCount && summary.status === 'no-data'
              ? colors.textTertiary : summary ? statusColor(summary.status, colors) : 'transparent';

            return (
              <Pressable
                key={key}
                testID={`day-button-${i}`}
                onPress={() => handleDayPress(date)}
                disabled={future}
                accessibilityLabel={[
                  `${getDayLabel(date)} ${date.getDate()}`,
                  today ? 'today' : null,
                  summary ? statusWords(summary.status) : null,
                ].filter(Boolean).join(', ')}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected, disabled: future }}
                style={({ pressed }) => [
                  styles.dayButton,
                  isSelected && { backgroundColor: colors.buttonPrimary },
                  future && styles.dayDisabled,
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[
                  styles.dayLabel,
                  { color: isSelected ? colors.textOnFill : future ? colors.textTertiary : colors.textSecondary },
                ]}>
                  {getDayLabel(date)}
                </Text>
                <Text adjustsFontSizeToFit numberOfLines={1} maxFontSizeMultiplier={Layout.maxNumericFontScale} style={[
                  styles.dayNumber,
                  { color: isSelected ? colors.textOnFill : future ? colors.textTertiary : colors.text },
                  today && !isSelected && { color: colors.tint },
                ]}>
                  {date.getDate()}
                </Text>
                <View style={[styles.statusDot, { backgroundColor: isSelected && summary?.mealCount ? colors.textOnFill : dotColor }]} />
              </Pressable>
            );
          })}
        </View>

        <Pressable
          testID="week-next"
          onPress={() => { haptics.tap(); onWeekChange(weekOffset + 1); }}
          disabled={!nextWeekHasLoggableDay}
          accessibilityLabel="Next week"
          accessibilityRole="button"
          accessibilityState={{ disabled: !nextWeekHasLoggableDay }}
          style={({ pressed }) => [styles.navButton, pressed && { opacity: 0.5 }]}
        >
          <Ionicons
            name="chevron-forward"
            size={20}
            color={!nextWeekHasLoggableDay ? colors.textTertiary : colors.text}
          />
        </Pressable>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  container: {
    paddingVertical: Spacing.xs,
  },
  weekNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // A full 44 pt square, flush to the screen edge (the days are about 2 pt narrower each)
  navButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daysRow: {
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.xxs,
  },
  dayButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.xs,
    borderRadius: Radius.medium,
    minHeight: 44,
  },
  dayDisabled: {
    opacity: 0.4,
  },
  dayLabel: {
    ...Typography.caption2,
    fontWeight: '500',
    marginBottom: 2,
  },
  dayNumber: {
    ...Typography.headline,
    fontVariant: ['tabular-nums'],
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginTop: Spacing.xs,
  },
});
