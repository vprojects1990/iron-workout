import React from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Layout } from '@/constants/Spacing';
import { FULL_DAYS } from '@/constants/Labels';
import { WeekCalendar } from './WeekCalendar';

interface WeekStripProps {
  workoutCount: number;
  /** One weekday per scheduled workout, Monday first. */
  plannedDays: number[];
  workoutDays: number[];
}

/** Weekly totals count sessions. The calendar marks distinct days. */
export function WeekStrip({ workoutCount, plannedDays, workoutDays }: WeekStripProps) {
  const colors = useColors();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 360 || fontScale > 1.2;
  const plannedPerWeek = plannedDays.length;
  const summary = plannedPerWeek > 0
    ? `${workoutCount} of ${plannedPerWeek}`
    : `${workoutCount} ${workoutCount === 1 ? 'workout' : 'workouts'}`;

  const days = FULL_DAYS.map((day, i) =>
    workoutDays.includes(i) ? day + ' completed' : plannedDays.includes(i) ? day + ' planned' : ''
  ).filter(Boolean).join(', ');

  return (
    <View style={stacked ? styles.stacked : styles.row} accessible accessibilityLabel={`${summary} this week. ${days}`}>
      <View style={{ flexShrink: 1 }}>
        <Text style={[Typography.footnote, { color: colors.textSecondary }]}>This week</Text>
        <Text style={[styles.summary, { color: colors.text }]}>{summary}</Text>
      </View>
      <View style={stacked ? undefined : styles.calendar}>
        <WeekCalendar plannedDays={plannedDays} workoutDays={workoutDays} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stacked: { gap: Spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.lg,
    paddingHorizontal: Spacing.xs,
  },
  summary: {
    ...Typography.headline,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  calendar: {
    flex: 1,
    minWidth: Layout.weekCalendarMinWidth,
  },
});

export default WeekStrip;
