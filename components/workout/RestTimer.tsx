import React, { useEffect } from 'react';
import { StyleSheet, View, Pressable, AccessibilityInfo } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { Text, useColors } from '@/components/Themed';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';

interface RestTimerProps {
  seconds: number;
  /** The set this rest follows; the row sits directly under it. */
  afterSetNumber: number;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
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
export function RestTimer({ seconds, afterSetNumber, onAdjust, onSkip }: RestTimerProps) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();

  // VoiceOver ignores live regions: announce once when this rest starts (under a new set)
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`Rest after set ${afterSetNumber}, ${formatRest(seconds)}`);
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
      style={[styles.row, { backgroundColor: colors.fillTertiary }]}
      accessibilityLiveRegion="polite"
      testID={`rest-after-set-${afterSetNumber}`}
    >
      <View
        style={styles.timeBlock}
        accessible
        accessibilityLabel={`Rest after set ${afterSetNumber}, ${seconds} seconds left`}
      >
        <Text style={[styles.label, { color: colors.textSecondary }]}>Rest</Text>
        <Text style={[styles.time, { color: colors.accent }]}>{formatRest(seconds)}</Text>
      </View>
      <View style={styles.controls}>
        {control('−15', 'Remove 15 seconds', () => onAdjust(-15))}
        {control('+15', 'Add 15 seconds', () => onAdjust(15))}
        {control('Skip', 'Skip rest', onSkip)}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radius.medium,
    paddingVertical: Spacing.xs,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.xs,
    marginVertical: Spacing.xs,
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
    ...TextStyles.numericInput,
    fontSize: 24,
    lineHeight: 30,
  },
  controls: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  control: {
    minWidth: 52,
    height: 44,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  controlText: {
    ...Typography.subhead,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});

export default RestTimer;
