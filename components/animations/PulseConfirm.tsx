import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';

interface PulseConfirmProps {
  /** The ring's colour (the same hue as the thing being confirmed). */
  color: string;
  /** The ring's corner radius: half the size for a circle. */
  radius: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}

/** How long the ring takes to spread and fade. */
export const PULSE_MS = 450;

/**
 * Confirms a rare success with one ring that spreads out from the element and fades, once, on
 * mount. Reserved for moments like finishing a workout, never for frequent actions (DESIGN.md,
 * Motion budget). With Reduce Motion on, nothing moves: the element just appears.
 */
export function PulseConfirm({ color, radius, style, children }: PulseConfirmProps) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!reduceMotion) progress.value = withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.cubic) });
    // Once, on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: progress.value === 0 ? 0 : 0.5 * (1 - progress.value),
    transform: [{ scale: 1 + 0.35 * progress.value }],
  }));

  return (
    <View style={style}>
      {reduceMotion ? null : (
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: radius, borderWidth: 2, borderColor: color }, ringStyle]}
          testID="pulse-ring"
        />
      )}
      {children}
    </View>
  );
}

export default PulseConfirm;
