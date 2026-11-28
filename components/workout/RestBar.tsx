import React from 'react';
import { StyleSheet, View, Pressable } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { Text, useColors } from '@/components/Themed';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';

interface RestBarProps {
  seconds: number;
  onAdjust: (deltaSeconds: number) => void;
  onSkip: () => void;
  bottomInset: number;
}

export function formatRest(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/** Compact rest countdown docked above the home indicator; never hides the workout. */
export function RestBar({ seconds, onAdjust, onSkip, bottomInset }: RestBarProps) {
  const colors = useColors();

  const control = (label: string, a11y: string, onPress: () => void) => (
    <Pressable
      onPress={() => { haptics.tap(); onPress(); }}
      style={({ pressed }) => [styles.control, { backgroundColor: colors.fillTertiary, opacity: pressed ? 0.6 : 1 }]}
      accessibilityRole="button"
      accessibilityLabel={a11y}
    >
      <Text style={[styles.controlText, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(150)}
      style={[
        styles.bar,
        { backgroundColor: colors.card, borderColor: colors.separator, bottom: bottomInset + Spacing.sm },
      ]}
      accessibilityLiveRegion="polite"
    >
      <View style={styles.timeBlock} accessible accessibilityLabel={`Rest, ${seconds} seconds left`}>
        <Text style={[styles.label, { color: colors.textTertiary }]}>REST</Text>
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
  bar: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.sm,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    borderRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
  },
  timeBlock: {
    justifyContent: 'center',
  },
  label: {
    ...TextStyles.statLabel,
  },
  time: {
    ...TextStyles.numericInput,
    fontSize: 28,
    lineHeight: 34,
  },
  controls: {
    flexDirection: 'row',
    gap: Spacing.xs,
  },
  control: {
    minWidth: 52,
    height: 44,
    borderRadius: Radius.large,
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

export default RestBar;
