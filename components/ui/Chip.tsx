import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing, useReducedMotion } from 'react-native-reanimated';
import { Text, useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  accessibilityHint?: string;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PRESS = { duration: 90, easing: Easing.out(Easing.quad) };

/**
 * A single-select chip, styled like the split wizard's day chips.
 * The press shows the moment a finger lands; the selection itself changes instantly
 * with no bounce (a tap carries no momentum).
 */
export function Chip({ label, selected, onPress, accessibilityHint }: ChipProps) {
  const colors = useColors();
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);
  // Reduce Motion: dim on press instead of shrinking
  const reduceMotion = useReducedMotion();
  const pressStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], opacity: opacity.value }));

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={() => {
        if (reduceMotion) opacity.value = withTiming(0.7, PRESS);
        else scale.value = withTiming(0.97, PRESS);
      }}
      onPressOut={() => {
        if (reduceMotion) opacity.value = withTiming(1, PRESS);
        else scale.value = withTiming(1, PRESS);
      }}
      style={[
        styles.chip,
        { backgroundColor: selected ? colors.buttonPrimary : colors.backgroundSecondary },
        pressStyle,
      ]}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
    >
      <Text style={[styles.label, { color: selected ? colors.buttonPrimaryText : colors.text }]}>{label}</Text>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: Layout.listItemMinHeight,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.medium,
  },
  label: {
    ...Typography.subhead,
    fontWeight: '600',
  },
});

export default Chip;
