import { Pair } from '@/components/charts/Compact';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { roundHalf } from '@/utils/records';
import type { SessionRecord, VolumeComparison } from '@/utils/sessionSummary';

interface SummaryHighlightsProps {
  records: SessionRecord[];
  comparison: VolumeComparison | null;
  /** The unit each record is shown in (an exercise's own unit, else the default). */
  unitFor: (exerciseId: string) => WeightUnit;
  unit: WeightUnit;
}

/**
 * A weight in the display unit, grouped the device's way:
 * - whole: totals (1,760);
 * - tenth: a logged weight, as it was entered (101.25 kg reads 101.3, like the rest of the app);
 * - half: an estimate (est. 1RM), matching the live PR card.
 */
export function formatKg(kg: number, unit: WeightUnit, round: 'whole' | 'tenth' | 'half'): string {
  const v = convertWeight(kg, unit);
  const n = round === 'whole' ? Math.round(v) : round === 'tenth' ? Math.round(v * 10) / 10 : roundHalf(v);
  return `${n.toLocaleString()} ${unit}`;
}

/** How volume moved against last time, rounded to the display unit. */
export function volumeChange(
  c: VolumeComparison,
  unit: WeightUnit,
): { direction: 'up' | 'down' | 'same'; text: string } {
  const delta = Math.round(convertWeight(Math.abs(c.deltaKg), unit));
  if (delta === 0) return { direction: 'same', text: 'Same as last time' };
  const direction = c.deltaKg > 0 ? 'up' : 'down';
  return {
    direction,
    text: `${direction === 'up' ? 'Up' : 'Down'} ${delta.toLocaleString()} ${unit} on last time`,
  };
}

/**
 * The best moments of the workout, on its last screen (peak-end): the records you set, in Effort
 * Coral, and your working volume against the last time you did these lifts.
 */
export function SummaryHighlights({ records, comparison, unitFor, unit }: SummaryHighlightsProps) {
  const colors = useColors();
  if (records.length === 0 && !comparison) return null;
  const change = comparison ? volumeChange(comparison, unit) : null;

  return (
    <View style={styles.wrap} testID="summary-highlights">
      {records.length > 0 ? (
        <View style={styles.records}>
          <Text style={[styles.heading, { color: colors.accentText }]} accessibilityRole="header">
            {records.length === 1 ? 'New personal record' : `${records.length} new personal records`}
          </Text>
          {records.map((r) => (
            <View key={r.exerciseId} style={{ alignSelf: 'stretch', gap: 6 }}>
              <View style={styles.recordRow} testID="summary-record">
                <Ionicons name="trophy" size={14} color={colors.prBadge} />
                <Text style={[styles.recordText, { color: colors.text }]} numberOfLines={1}>
                  {r.exerciseName}
                </Text>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.recordValue, { color: colors.text }]}>
                    {r.kind === 'e1rm' ? 'est. 1RM ' : ''}
                    {formatKg(r.valueKg, unitFor(r.exerciseId), r.kind === 'e1rm' ? 'half' : 'tenth')}
                  </Text>
                  {r.previousKg != null && (
                    <Text style={{ color: colors.textSecondary }}>
                      From {formatKg(r.previousKg, unitFor(r.exerciseId), r.kind === 'e1rm' ? 'half' : 'tenth')}
                    </Text>
                  )}
                </View>
              </View>
              {r.previousKg != null && <Pair previous={r.previousKg} current={r.valueKg} />}
            </View>
          ))}
        </View>
      ) : null}
      {change && comparison ? (
        <Text style={[styles.volume, { color: colors.textSecondary }]} testID="summary-volume">
          Volume {formatKg(comparison.currentKg, unit, 'whole')}
          {' · '}
          {/* More volume is an achievement, so Effort Coral (the Signal Rule); otherwise neutral */}
          <Text style={{ color: change.direction === 'up' ? colors.accentText : colors.textSecondary }}>
            {change.text}
          </Text>
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: Spacing.xl,
    alignSelf: 'stretch',
    gap: Spacing.md,
  },
  records: {
    gap: Spacing.xs,
  },
  heading: {
    ...Typography.subhead,
    fontWeight: '600',
    textAlign: 'center',
  },
  recordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  recordText: {
    ...Typography.body,
    flexShrink: 1,
  },
  recordValue: {
    ...Typography.body,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  volume: {
    ...Typography.subhead,
    textAlign: 'center',
  },
});

export default SummaryHighlights;
