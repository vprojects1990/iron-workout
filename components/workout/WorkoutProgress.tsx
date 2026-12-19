import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';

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
  const count = total ? `${done} of ${total} sets` : '';
  const estimate = minutes ? `~${minutes} min left` : '';
  const label = [count, estimate].filter(Boolean).join(' · ');
  const fraction = Math.min(1, done / Math.max(1, total));

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole={total ? 'progressbar' : 'text'}
      accessibilityLabel={total ? 'Working sets' : estimate}
      accessibilityValue={total ? { min: 0, max: total, now: done, text: label } : undefined}
      testID="workout-progress"
    >
      <View style={styles.labels}>
        {count ? <Text style={[styles.label, { color: colors.text }]}>{count}</Text> : null}
        {estimate ? <Text style={[styles.label, { color: colors.textSecondary }]}>{estimate}</Text> : null}
      </View>
      {total > 0 && (
        <View style={[styles.track, { backgroundColor: colors.fillTertiary }]}>
          <View style={[styles.fill, { width: `${fraction * 100}%`, backgroundColor: colors.success }]} testID="workout-progress-fill" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.xs, paddingHorizontal: Spacing.lg, paddingTop: Spacing.xs },
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    columnGap: Spacing.sm,
  },
  track: {
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  fill: {
    height: 4,
    borderRadius: 2,
  },
  label: {
    ...Typography.footnote,
    fontVariant: ['tabular-nums'],
  },
});

export default WorkoutProgress;
