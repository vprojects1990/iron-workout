import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { Typography } from '@/constants/Typography';

interface WeekCalendarProps {
  workoutDays: number[]; // Array of day indices (0 = Monday, 6 = Sunday) that had workouts
}

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function WeekCalendar({ workoutDays }: WeekCalendarProps) {
  const colors = useColors();

  // Get current day of week (0 = Monday in our system)
  const today = new Date();
  const currentDay = (today.getDay() + 6) % 7; // Convert Sunday=0 to Monday=0

  return (
    <View style={styles.container}>
      {DAY_LABELS.map((label, index) => {
        const hasWorkout = workoutDays.includes(index);
        const isToday = index === currentDay;
        const isPast = index < currentDay;

        return (
          <View key={index} style={styles.dayContainer}>
            <Text
              maxFontSizeMultiplier={Layout.maxNumericFontScale}
              style={[
                styles.dayLabel,
                { color: isToday ? colors.text : colors.textTertiary },
                isToday && styles.todayLabel,
              ]}
            >
              {label}
            </Text>
            <View
              style={[
                styles.dot,
                {
                  backgroundColor: hasWorkout ? colors.success : isPast ? colors.separatorOpaque : 'transparent',
                },
                !hasWorkout && !isPast && !isToday && { borderWidth: 1.5, borderColor: colors.separatorOpaque },
                isToday && styles.todayDot,
                isToday && !hasWorkout && { borderColor: colors.tint, borderWidth: 2 },
              ]}
            >
              {hasWorkout && (
                <View style={[styles.dotInner, { backgroundColor: colors.success }]} />
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xs,
  },
  dayContainer: {
    alignItems: 'center',
    gap: Spacing.xs,
  },
  dayLabel: {
    ...Typography.caption2,
    fontWeight: '600',
  },
  todayLabel: {
    fontWeight: '700',
  },
  dot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  dotInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});

export default WeekCalendar;
