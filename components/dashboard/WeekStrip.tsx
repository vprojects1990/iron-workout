import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Layout } from '@/constants/Spacing';
import { WeekCalendar } from './WeekCalendar';

interface WeekStripProps {
  workoutCount: number;
  /** Workouts scheduled per week (templates with a weekday), or 0 if none are scheduled. */
  plannedPerWeek: number;
  workoutDays: number[];
}

/** One compact line of weekly progress: "2 of 4 this week" plus the Mon–Sun dots. */
export function WeekStrip({ workoutCount, plannedPerWeek, workoutDays }: WeekStripProps) {
  const colors = useColors();
  const summary = plannedPerWeek > 0
    ? `${workoutCount} of ${plannedPerWeek} this week`
    : `${workoutCount} ${workoutCount === 1 ? 'workout' : 'workouts'} this week`;

  return (
    <View style={styles.row} accessible accessibilityLabel={summary}>
      <Text style={[styles.summary, { color: colors.text }]} numberOfLines={2}>{summary}</Text>
      <View style={styles.calendar}>
        <WeekCalendar workoutDays={workoutDays} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.lg,
    paddingHorizontal: Spacing.xs,
  },
  summary: {
    ...Typography.subhead,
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
