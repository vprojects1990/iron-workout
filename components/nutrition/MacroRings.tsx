import React from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useColors } from '@/components/Themed';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';
import type { MacroTotals } from '@/hooks/useMealTracking';

interface MacroRingsProps {
  totals: MacroTotals;
  targets: MacroTotals;
}

type MacroKey = keyof MacroTotals;

const RING_SIZE = 64;
const STROKE_WIDTH = 6;
const RADIUS = (RING_SIZE - STROKE_WIDTH) / 2;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function MacroRing({
  current,
  target,
  color,
  textColor,
  label,
  unit,
  bgColor,
  spacious,
}: {
  current: number;
  target: number;
  color: string;
  /** The label's colour: a text-safe shade of the ring colour. */
  textColor: string;
  label: string;
  unit: string;
  bgColor: string;
  spacious: boolean;
}) {
  const colors = useColors();
  const progress = target > 0 ? Math.min(current / target, 1) : 0;
  const strokeDashoffset = CIRCUMFERENCE * (1 - progress);

  return (
    <View style={[styles.ringItem, { width: spacious ? '50%' : '25%' }]}>
      <Svg width={RING_SIZE} height={RING_SIZE}>
        {/* Background ring */}
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RADIUS}
          stroke={bgColor}
          strokeWidth={STROKE_WIDTH}
          fill="none"
        />
        {/* Progress ring */}
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={RADIUS}
          stroke={color}
          strokeWidth={STROKE_WIDTH}
          fill="none"
          strokeDasharray={`${CIRCUMFERENCE} ${CIRCUMFERENCE}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          rotation="-90"
          origin={`${RING_SIZE / 2}, ${RING_SIZE / 2}`}
        />
      </Svg>
      <Text style={[styles.macroLabel, { color: textColor }]}>{label}</Text>
      <View style={styles.macroValues}>
        <Text style={[styles.currentValue, { color: colors.text }]}>{Math.round(current)}</Text>
        <Text style={[styles.targetValue, { color: colors.textTertiary }]}>/ {Math.round(target)} {unit}</Text>
      </View>
    </View>
  );
}

export function MacroRings({ totals, targets }: MacroRingsProps) {
  const colors = useColors();

  const { width, fontScale } = useWindowDimensions();
  const spacious = (width - 32) / Math.max(1, fontScale) < 320;

  // Rings keep the bright fills; labels use text-safe shades (blue and orange fail as text in light mode)
  const macros: { key: MacroKey; label: string; color: string; textColor: string; unit: string }[] = [
    { key: 'calories', label: 'Calories', color: colors.text, textColor: colors.text, unit: 'kcal' },
    { key: 'protein', label: 'Protein', color: colors.systemBlue, textColor: colors.macroProteinText, unit: 'g' },
    { key: 'carbs', label: 'Carbs', color: colors.systemOrange, textColor: colors.macroCarbsText, unit: 'g' },
    { key: 'fat', label: 'Fat', color: colors.macroFat, textColor: colors.macroFat, unit: 'g' },
  ];

  return (
    <View style={styles.container}>
      {macros.map(({ key, label, color, textColor, unit }) => (
        <MacroRing
          key={key}
          spacious={spacious}
          current={totals[key]}
          target={targets[key]}
          color={color}
          textColor={textColor}
          label={label}
          unit={unit}
          bgColor={colors.separatorOpaque}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: Spacing.lg,
    paddingVertical: Spacing.lg,
  },
  ringItem: {
    alignItems: 'center',
  },
  macroLabel: {
    ...Typography.caption1,
    fontWeight: '600',
    marginTop: Spacing.xs,
  },
  macroValues: {
    alignItems: 'center',
    marginTop: Spacing.xs,
  },
  currentValue: {
    ...TextStyles.statValueSmall,
    fontSize: 16,
    lineHeight: 20,
  },
  targetValue: {
    ...Typography.caption2,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
