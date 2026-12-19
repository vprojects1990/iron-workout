import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { TextStyles } from '@/constants/Typography';
import { Spacing, Layout } from '@/constants/Spacing';

interface WorkoutProgressProps {
  done: number;
  total: number;
  minutes?: number;
}

/**
 * "12 of 18 sets" with a thin mint bar, under the active workout's header. Seeing the finish line
 * get closer is what keeps you going (goal-gradient). Working sets only, the same as the summary.
 */
export function WorkoutProgress({ done, total, minutes }: WorkoutProgressProps) {
  const colors = useColors();
  if (total === 0 && !minutes) return null;
  const label = [total ? `${done} of ${total} sets` : '', minutes ? `~${minutes} min left` : ''].filter(Boolean).join(' · ');
  const fraction = Math.min(1, done / Math.max(1, total));

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Working sets"
      accessibilityValue={{ min: 0, max: total, now: done, text: label }}
      testID="workout-progress"
    >
      <View style={[styles.track, { backgroundColor: colors.fillTertiary }]}>
        <View style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: colors.success }]} testID="workout-progress-fill" />
      </View>
      <Text style={[styles.label, { color: colors.textSecondary }]} maxFontSizeMultiplier={Layout.maxNumericFontScale}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
  },
  track: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
  label: {
    ...TextStyles.numericSmall,
    fontVariant: ['tabular-nums'],
  },
});

export default WorkoutProgress;
