import React, { useEffect, useRef } from 'react';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Easing, useReducedMotion, withTiming } from 'react-native-reanimated';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface IconSwapProps {
  name: IconName;
  size: number;
  color: string;
}

/** How long a swapped icon takes to settle. */
export const SWAP_MS = 180;

/** The new icon fades and scales in from 60%, starting on its first native frame (no flash). */
export function swapIn() {
  'worklet';
  const config = { duration: SWAP_MS, easing: Easing.out(Easing.cubic) };
  return {
    initialValues: { opacity: 0, transform: [{ scale: 0.6 }] },
    animations: { opacity: withTiming(1, config), transform: [{ scale: withTiming(1, config) }] },
  };
}

/**
 * An icon that fades and scales in when its name changes, instead of a hard swap. The old icon
 * goes at once. The first render is static. With Reduce Motion on, the new icon just appears.
 */
export function IconSwap({ name, size, color }: IconSwapProps) {
  const reduceMotion = useReducedMotion();
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
  }, []);

  return (
    // Keyed by name: a new icon is a new view, so its entering animation runs from the first frame
    <Animated.View key={name} entering={mounted.current && !reduceMotion ? swapIn : undefined} testID="icon-swap">
      <Ionicons name={name} size={size} color={color} />
    </Animated.View>
  );
}

export default IconSwap;
