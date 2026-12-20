import React from 'react';
import { Text, Pressable, StyleSheet } from 'react-native';
import { useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing } from '@/constants/Spacing';
import type { FoodItem } from '@/utils/foodSearch';

interface FoodResultRowProps {
  food: FoodItem;
  onSelect: (food: FoodItem) => void;
}

export function FoodResultRow({ food, onSelect }: FoodResultRowProps) {
  const colors = useColors();
  const protein = Math.round(food.proteinPer100g * 10) / 10;

  return (
    <Pressable
      onPress={() => onSelect(food)}
      style={({ pressed }) => [styles.row, { backgroundColor: colors.card, borderColor: colors.separator }, pressed && { backgroundColor: colors.fillPrimary }]}
      accessibilityRole="button"
      accessibilityLabel={`${food.description}, ${Math.round(food.caloriesPer100g)} calories and ${protein} grams protein per 100 grams`}
    >
      <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
        {food.description}
      </Text>
      <Text style={[styles.details, { color: colors.textSecondary }]}>
        {Math.round(food.caloriesPer100g)} kcal · <Text style={{ color: colors.macroProteinText }}>{protein}g protein</Text> per 100g
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    padding: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.xs,
  },
  name: { ...Typography.headline },
  details: { ...Typography.subhead, fontVariant: ['tabular-nums'] },
});
