import React from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';
import { useColors } from '@/components/Themed';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { getMealPhotoUri } from '@/utils/mealImage';
import type { MealLog } from '@/db/schema';

interface MealCardProps {
  meal: MealLog;
  onPress: () => void;
}

export function MealCard({ meal, onPress }: MealCardProps) {
  const colors = useColors();

  return (
    <Pressable
      testID="meal-card"
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${meal.name}, ${meal.calories} calories, ${Math.round(meal.protein)} grams protein, ${Math.round(meal.carbs)} grams carbs, ${Math.round(meal.fat)} grams fat`}
      accessibilityHint="Double tap to edit"
      style={({ pressed }) => [styles.container, { backgroundColor: colors.card }, pressed && { backgroundColor: colors.fillPrimary }]}
    >
      {meal.photoFilename && (
        <Image
          testID="meal-photo"
          source={{ uri: getMealPhotoUri(meal.photoFilename) }}
          style={styles.photo}
        />
      )}
      <View style={styles.content}>
        <View style={styles.heading}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {meal.name}
          </Text>
          <Text style={[styles.energy, { color: colors.text }]}>{meal.calories} kcal</Text>
        </View>
        <View style={styles.macros}>
          <Text style={[styles.macroText, { color: colors.macroProteinText }]}>{Math.round(meal.protein)}g protein</Text>
          <Text style={[styles.macroText, { color: colors.macroCarbsText }]}>{Math.round(meal.carbs)}g carbs</Text>
          <Text style={[styles.macroText, { color: colors.macroFat }]}>{Math.round(meal.fat)}g fat</Text>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    padding: Spacing.lg,
    borderRadius: Radius.large,
    alignItems: 'center',
  },
  photo: {
    width: 48,
    height: 48,
    borderRadius: Radius.medium,
    marginRight: Spacing.md,
  },
  content: {
    flex: 1,
  },
  heading: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.sm, alignItems: 'baseline' },
  energy: { ...Typography.subhead, fontWeight: '600', fontVariant: ['tabular-nums'] },
  name: {
    flex: 1,
    ...Typography.headline,
    marginBottom: Spacing.xs,
  },
  macros: {
    flexWrap: 'wrap',
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  macroText: {
    ...Typography.footnote,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
});
