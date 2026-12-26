import React from 'react';
import { StyleSheet, View, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/utils/feedback';
import { Text, useColors } from '@/components/Themed';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';

interface StepperProps {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  /** Read after the number by VoiceOver, e.g. "sets". */
  unit?: string;
}

/** A labelled − value + row. The value is an entered number, so it's set in Space Mono. */
export function Stepper({ label, value, min, max, onChange, unit }: StepperProps) {
  const colors = useColors();
  const step = (delta: number) => {
    const next = Math.min(max, Math.max(min, value + delta));
    if (next === value) return;
    void Haptics.selectionAsync();
    onChange(next);
  };

  const button = (delta: -1 | 1) => {
    const disabled = delta < 0 ? value <= min : value >= max;
    return (
      <Pressable
        onPress={() => step(delta)}
        disabled={disabled}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: pressed ? colors.fillPrimary : colors.fillTertiary },
        ]}
        accessibilityRole="button"
        accessibilityLabel={`${delta < 0 ? 'Decrease' : 'Increase'} ${label.toLowerCase()}`}
        accessibilityState={{ disabled }}
      >
        <Ionicons
          name={delta < 0 ? 'remove' : 'add'}
          size={22}
          color={disabled ? colors.textQuaternary : colors.tint}
        />
      </Pressable>
    );
  };

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: `${value}${unit ? ` ${unit}` : ''}` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={e => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View style={styles.controls}>
        {button(-1)}
        <Text style={[styles.value, { color: colors.text }]}>{value}</Text>
        {button(1)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: Layout.listItemMinHeight,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  label: {
    ...Typography.body,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  button: {
    width: Layout.listItemMinHeight,
    height: Layout.listItemMinHeight,
    borderRadius: Radius.medium,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    ...TextStyles.numericSmall,
    minWidth: 32,
    textAlign: 'center',
  },
});

export default Stepper;
