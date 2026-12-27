import React from 'react';
import { View, Text, Pressable, StyleSheet, ViewStyle } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import * as Haptics from '@/utils/feedback';
import { useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Radius, Spacing } from '@/constants/Spacing';

interface SegmentedControlProps<T extends string> {
  options: { label: string; value: T }[];
  selectedValue: T;
  onValueChange: (value: T) => void;
  accessibilityPrefix?: string;
  hapticFeedback?: boolean;
  style?: ViewStyle;
}

export function SegmentedControl<T extends string>({
  options,
  selectedValue,
  onValueChange,
  accessibilityPrefix,
  hapticFeedback = true,
  style,
}: SegmentedControlProps<T>) {
  const colors = useColors();
  const selectedIndex = options.findIndex((opt) => opt.value === selectedValue);

  const handleSelect = (value: T) => {
    if (value === selectedValue) return;
    if (hapticFeedback) {
      Haptics.selectionAsync();
    }
    onValueChange(value);
  };

  return (
    <View
      style={[styles.container, { backgroundColor: colors.fillTertiary }, style]}
      // iOS has no tab-list trait for a plain view; the tab bar trait makes VoiceOver count the
      // segments ("1 of 2"). Each segment is a button with a selected state, like UISegmentedControl
      accessibilityRole="tabbar"
    >
      {options.map(option => {
        const isSelected = option.value === selectedValue;
        return (
          // The whole 44 pt segment takes the tap; the visible thumb is drawn 2 pt inside it
          <Pressable
            key={option.value}
            onPress={() => handleSelect(option.value)}
            accessibilityRole="button"
            accessibilityLabel={accessibilityPrefix ? accessibilityPrefix + ' ' + option.label : undefined}
            accessibilityState={{ selected: isSelected }}
            style={styles.option}
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.thumb,
                  isSelected && [styles.selectedOption, { backgroundColor: colors.card }],
                  pressed && { opacity: 0.7 },
                ]}
              >
                <Text
                  style={[
                    styles.optionText,
                    { color: isSelected ? colors.text : colors.textSecondary },
                    isSelected && styles.selectedOptionText,
                  ]}
                >
                  {option.label}
                </Text>
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: Radius.medium,
  },
  // A full 44 pt tap target (DESIGN.md); the 2 pt padding is the frame around the thumb
  option: {
    flex: 1,
    minHeight: 44,
    padding: 2,
  },
  thumb: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.small,
  },
  selectedOption: {
    // The iOS segmented thumb lift, tinted with the navy ink rather than pure black
    shadowColor: '#1A1A2E',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  optionText: {
    ...Typography.footnote,
    fontWeight: '500',
  },
  selectedOptionText: {
    fontWeight: '600',
  },
});

export default SegmentedControl;
