import React, { useEffect, useState } from 'react';
import { StyleSheet, View, Pressable, AccessibilityInfo } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { Text, useColors } from '@/components/Themed';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { EffortChips } from './EffortChips';

interface RestTimerProps {
  seconds: number;
  /** The set this rest follows; the row sits directly under it. */
  afterSetNumber: number;
  /** How that set is spoken: "set 2" or "warm-up set". */
  afterSetLabel?: string;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
  /** "How hard?" for the set just logged (left out after a warm-up). */
  effort?: { editing?: boolean; value: number | null; onChange: (rir: number | null) => void; setLabel: string };
}

export function formatRest(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * The rest countdown, shown inline directly under the set just completed so it reads as the
 * rest between that set and the next. Flat row, Space Mono digits in Effort Coral.
 */
export function RestTimer({ seconds, afterSetNumber, afterSetLabel, onAdjust, onSkip, effort }: RestTimerProps) {
  const [rating, setRating] = useState(false);
  const spokenSet = afterSetLabel ?? `set ${afterSetNumber}`;
  const colors = useColors();
  const reduceMotion = useReducedMotion();

  // VoiceOver ignores live regions: announce once when this rest starts (under a new set)
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`Rest after ${spokenSet}, ${formatRest(seconds)}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [afterSetNumber]);

  const control = (label: string, a11y: string, onPress: () => void) => (
    <Pressable
      onPress={() => {
        haptics.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.control,
        { backgroundColor: pressed ? colors.fillPrimary : colors.card },
      ]}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Text style={[styles.controlText, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(150)}
      exiting={reduceMotion ? undefined : FadeOut.duration(120)}
      style={[styles.box, { backgroundColor: colors.fillTertiary }]}
      accessibilityLiveRegion="polite"
      testID={`rest-after-set-${afterSetNumber}`}
    >
      <View style={styles.row}>
      <View
        style={styles.timeBlock}
        accessible
        accessibilityLabel={`Rest after ${spokenSet}, ${seconds} seconds left`}
      >
        <Text style={[styles.label, { color: colors.textSecondary }]}>Rest</Text>
        <Text style={[styles.time, { color: colors.restTimerText }]}>{formatRest(seconds)}</Text>
      </View>
      <View style={styles.controls}>
        {control('−15', 'Remove 15 seconds', () => onAdjust(-15))}
        {control('+15', 'Add 15 seconds', () => onAdjust(15))}
        {control('Skip', 'Skip rest', onSkip)}
      </View>
      </View>
      {effort && !effort.editing && !rating && (
        <Pressable accessibilityRole="button" onPress={() => setRating(true)}
          style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={[styles.controlText, { color: colors.tint }]}>Rate effort</Text>
        </Pressable>
      )}
      {effort && (effort.editing || rating) ? <EffortChips value={effort.value} onChange={effort.onChange} setLabel={effort.setLabel} /> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: Radius.medium,
    paddingVertical: Spacing.xs,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.xs,
    marginVertical: Spacing.xxs,
    gap: Spacing.xs,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeBlock: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: Spacing.sm,
  },
  label: {
    ...TextStyles.statLabel,
  },
  time: {
    ...TextStyles.clock,
    fontSize: 20,
    lineHeight: 24,
  },
  // 8 pt apart so a sweaty thumb doesn't hit Skip for +15
  controls: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  control: {
    minWidth: 52,
    minHeight: 44,
    borderRadius: Radius.small,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  controlText: {
    ...Typography.footnote,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});

export default RestTimer;
