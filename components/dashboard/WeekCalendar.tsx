import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Spacing, Layout } from '@/constants/Spacing';
import { Typography } from '@/constants/Typography';

interface WeekCalendarProps {
  plannedDays: number[];
  workoutDays: number[]; // Array of day indices (0 = Monday, 6 = Sunday) that had workouts
}

const DAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function WeekCalendar({ workoutDays, plannedDays }: WeekCalendarProps) {
  const colors = useColors();

  // Get current day of week (0 = Monday in our system)
  const today = new Date();
  const currentDay = (today.getDay() + 6) % 7; // Convert Sunday=0 to Monday=0

  return (
    <View style={styles.container}>
      {DAY_LABELS.map((label, index) => {
        const hasWorkout = workoutDays.includes(index);
        const isToday = index === currentDay;
        const planned = plannedDays.includes(index);

        return (
          <View key={index} style={styles.dayContainer}>
            <Text
              maxFontSizeMultiplier={Layout.maxNumericFontScale}
              style={[
                styles.dayLabel,
                { color: isToday ? colors.tint : colors.textSecondary },
                isToday && styles.todayLabel,
              ]}
            >
              {label}
            </Text>
            <View
              style={[
                styles.dot,
                hasWorkout && { backgroundColor: colors.success },
                !hasWorkout && planned && { borderWidth: 1.5, borderColor: colors.textTertiary },
                isToday && { borderColor: colors.tint, borderWidth: 2 },
              ]}
            >
              {hasWorkout ? (
                <Ionicons name="checkmark" size={16} color={colors.textOnLightFill} />
              ) : !planned && !isToday ? (
                <View style={[styles.dotInner, { backgroundColor: colors.separatorOpaque }]} />
              ) : null}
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
  dotInner: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});

export default WeekCalendar;
