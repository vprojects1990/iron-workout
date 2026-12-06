import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  Easing,
} from 'react-native-reanimated';
import { useColors } from '@/components/Themed';
import { Spacing, Radius } from '@/constants/Spacing';

/**
 * Placeholder layout shown while a screen's first load runs, shaped like what's coming so
 * nothing jumps when it arrives. One gentle pulse drives the whole group (not one per block);
 * with Reduce Motion it stays still. VoiceOver hears a single "Loading".
 */
export function Skeleton({ children, style, testID = 'skeleton' }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(withTiming(0.5, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true);
    return () => cancelAnimation(opacity);
  }, [reduceMotion, opacity]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View
      style={style}
      accessible
      accessibilityLabel="Loading"
      accessibilityState={{ busy: true }}
      testID={testID}
    >
      <Animated.View
        style={[styles.group, pulse]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        testID={`${testID}-bones`}
      >
        {children}
      </Animated.View>
    </View>
  );
}

/** One placeholder block: text lines, buttons, rings. */
export function Bone({
  width = '100%',
  height = 14,
  radius = Radius.xs,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const colors = useColors();
  return <View style={[{ width, height, borderRadius: radius, backgroundColor: colors.fillPrimary }, style]} />;
}

/** A grouped-list card's outline with placeholder rows: name over detail, like the real rows. */
export function CardBones({ rows = 3, header = false }: { rows?: number; header?: boolean }) {
  const colors = useColors();
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
      {header && (
        <View style={styles.cardHeader}>
          <Bone width="45%" height={20} />
          <Bone width="70%" height={12} />
        </View>
      )}
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.row}>
          <Bone width={i % 2 ? '55%' : '40%'} height={16} />
          <Bone width={i % 2 ? '35%' : '50%'} height={12} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.xl },
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cardHeader: { padding: Spacing.lg, gap: Spacing.sm },
  row: { minHeight: 60, paddingHorizontal: Spacing.lg, justifyContent: 'center', gap: Spacing.xs },
});
