import { macroEnergy } from '@/utils/metricCharts';
import { Ionicons } from '@expo/vector-icons';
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
  onDuplicate?: () => void;
}

export function MealCard({ meal, onPress, onDuplicate }: MealCardProps) {
  const colors = useColors();
  const energy=macroEnergy(meal.protein,meal.carbs,meal.fat);

  return (
    <View style={[styles.shell, { backgroundColor: colors.card }]}>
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
          {energy.some(n=>n>0) && (
            <View style={{height:7,borderRadius:4,overflow:'hidden',flexDirection:'row',marginTop:6}}>
              {energy.map((part,i)=><View key={i} style={{flex:part,backgroundColor:[colors.macroProteinText,colors.macroCarbsText,colors.macroFat][i]}}/>)}
            </View>
          )}
          <View style={styles.macros}>
            <Text style={[styles.macroText, { color: colors.macroProteinText }]}>{Math.round(meal.protein)}g protein</Text>
            <Text style={[styles.macroText, { color: colors.macroCarbsText }]}>{Math.round(meal.carbs)}g carbs</Text>
            <Text style={[styles.macroText, { color: colors.macroFat }]}>{Math.round(meal.fat)}g fat</Text>
          </View>
        </View>
      </Pressable>
      {onDuplicate && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Duplicate ${meal.name}`}
          accessibilityHint="Review a copy before saving" onPress={onDuplicate}
          style={({ pressed }) => [styles.copy, pressed && { opacity: 0.5 }]}>
          <Ionicons name="copy-outline" size={20} color={colors.tint} />
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  shell: { flexDirection: 'row', alignItems: 'center', borderRadius: Radius.large },
  copy: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  container: {
    flex: 1,
    flexDirection: 'row',
    paddingVertical: Spacing.md,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.xs,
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
