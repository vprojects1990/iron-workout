import React, { useEffect } from 'react';
import { StyleSheet, View, Dimensions, Pressable, AccessibilityInfo } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { Ionicons } from '@expo/vector-icons';
import { Confetti } from './Confetti';
import * as Haptics from '@/utils/feedback';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  FadeIn,
  FadeOut,
  useReducedMotion,
} from 'react-native-reanimated';
import type { PRKind } from '@/utils/records';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface PRCelebrationProps {
  visible: boolean;
  /** Heaviest weight, or best estimated 1-rep max (Epley). */
  kind: PRKind;
  exerciseName: string;
  /** The new record, in `unit`. */
  value: number;
  unit: string;
  previousBest?: number;
  onDismiss: () => void;
}

const KIND_LABEL: Record<PRKind, string> = {
  weight: 'Heaviest set',
  e1rm: 'Best estimated 1RM',
};

const fmt = (n: number) => (Number.isInteger(n) ? `${n}` : n.toFixed(1));

export function PRCelebration({
  visible,
  kind,
  exerciseName,
  value,
  unit,
  previousBest,
  onDismiss,
}: PRCelebrationProps) {
  const colors = useColors();
  const reduceMotion = useReducedMotion();
  const scale = useSharedValue(0.92);

  useEffect(() => {
    if (!visible) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    AccessibilityInfo.announceForAccessibility(
      `New PR. ${exerciseName}, ${KIND_LABEL[kind].toLowerCase()}, ${fmt(value)} ${unit}`
    );
    // A short settle into place, no overshoot or wobble (a tap carries no momentum).
    // With Reduce Motion the card only fades in (the overlay's FadeIn).
    scale.value = 0.92;
    scale.value = reduceMotion ? 1 : withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });

    const timeout = setTimeout(onDismiss, 3000);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const badgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 + (scale.value - 1) * 4 }],
  }));

  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  if (!visible) return null;

  const improvement = previousBest ? Math.round((value - previousBest) * 10) / 10 : null;

  return (
    <Animated.View
      entering={FadeIn.duration(200)}
      exiting={FadeOut.duration(200)}
      style={[styles.overlay, { backgroundColor: colors.scrimStrong }]}
      accessibilityViewIsModal
    >
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityLabel="Dismiss"
      />
      {reduceMotion ? null : (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Confetti active={visible} colors={[colors.prBadge, colors.success, '#FFD60A']} />
        </View>
      )}

      <Animated.View style={[styles.card, { backgroundColor: colors.card }, containerStyle]} pointerEvents="none">
        {/* Trophy/star icon */}
        <Animated.View style={[styles.iconContainer, badgeStyle, { backgroundColor: colors.prBadge + '20' }]}>
          <Ionicons name="trophy" size={48} color={colors.prBadge} />
        </Animated.View>

        {/* Title */}
        <Text style={[styles.title, { color: colors.prBadge }]}>New PR</Text>
        <Text style={[styles.kind, { color: colors.textSecondary }]}>{KIND_LABEL[kind]}</Text>

        {/* Exercise name */}
        <Text style={[styles.exerciseName, { color: colors.text }]} numberOfLines={1}>
          {exerciseName}
        </Text>

        {/* Weight */}
        <View style={styles.weightContainer}>
          <Text style={[styles.weight, { color: colors.text }]}>
            {fmt(value)}
          </Text>
          <Text style={[styles.unit, { color: colors.textSecondary }]}>{unit}</Text>
        </View>

        {/* Improvement */}
        {improvement !== null && improvement > 0 && (
          <View style={[styles.improvementBadge, { backgroundColor: colors.success + '20' }]}>
            <Ionicons name="arrow-up" size={14} color={colors.successText} />
            <Text style={[styles.improvementText, { color: colors.successText }]}>
              +{fmt(improvement)} {unit} on your previous best
            </Text>
          </View>
        )}

        {/* Dismiss hint */}
        <Text style={[styles.dismissHint, { color: colors.textTertiary }]}>
          Tap anywhere to dismiss
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
  },
  card: {
    width: SCREEN_WIDTH * 0.85,
    padding: Spacing.xxl,
    borderRadius: Radius.xl,
    alignItems: 'center',
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  title: {
    ...Typography.title1,
    fontWeight: '700',
  },
  kind: {
    ...Typography.subhead,
    marginTop: Spacing.xs,
    marginBottom: Spacing.md,
  },
  exerciseName: {
    ...Typography.title3,
    marginBottom: Spacing.md,
    textAlign: 'center',
  },
  weightContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginBottom: Spacing.lg,
  },
  weight: {
    ...TextStyles.statValueLarge,
  },
  unit: {
    ...Typography.title2,
    marginLeft: Spacing.xs,
  },
  improvementBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.full,
    gap: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  improvementText: {
    ...Typography.subhead,
    fontWeight: '600',
  },
  dismissHint: {
    ...Typography.caption1,
  },
});

export default PRCelebration;
