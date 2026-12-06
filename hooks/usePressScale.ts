import {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withSequence,
  withTiming,
  useReducedMotion,
} from 'react-native-reanimated';

interface PressScaleOptions {
  /** Scale when pressed. Default: 0.95 */
  pressedScale?: number;
  /** Whether to bounce back with overshoot. Default: true */
  bounce?: boolean;
  /** Overshoot scale on release. Default: 1.02 */
  overshootScale?: number;
  /** Spring config for press-in. */
  pressInConfig?: { damping?: number; stiffness?: number; mass?: number };
  /** Spring config for bounce. */
  bounceConfig?: { damping?: number; stiffness?: number; mass?: number };
  /** Spring config for settle. */
  settleConfig?: { damping?: number; stiffness?: number; mass?: number };
}

const DEFAULT_PRESS_IN = { damping: 15, stiffness: 400, mass: 0.8 };
const DEFAULT_BOUNCE = { damping: 8, stiffness: 350, mass: 0.6 };
const DEFAULT_SETTLE = { damping: 12, stiffness: 200, mass: 0.8 };

export function usePressScale(options: PressScaleOptions = {}) {
  const {
    pressedScale = 0.95,
    bounce = true,
    overshootScale = 1.02,
    pressInConfig = DEFAULT_PRESS_IN,
    bounceConfig = DEFAULT_BOUNCE,
    settleConfig = DEFAULT_SETTLE,
  } = options;

  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  // Reduce Motion: no scaling or overshoot, a quick dim instead, so the press still shows
  const reduceMotion = useReducedMotion();

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  const handlePressIn = () => {
    if (reduceMotion) {
      opacity.value = withTiming(0.7, { duration: 80 });
      return;
    }
    scale.value = withSpring(pressedScale, pressInConfig);
  };

  const handlePressOut = () => {
    if (reduceMotion) {
      opacity.value = withTiming(1, { duration: 120 });
      return;
    }
    if (bounce) {
      scale.value = withSequence(
        withSpring(overshootScale, bounceConfig),
        withSpring(1, settleConfig)
      );
    } else {
      scale.value = withSpring(1, pressInConfig);
    }
  };

  return { animatedStyle, handlePressIn, handlePressOut };
}
