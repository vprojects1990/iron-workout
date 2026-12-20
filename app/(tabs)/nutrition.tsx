import React, { useState, useCallback, useRef } from 'react';
import { StyleSheet, ScrollView, Pressable, Modal, View as RNView, Alert } from 'react-native';
import { Text, View, useColors } from '@/components/Themed';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NutritionWeek } from '@/components/nutrition/NutritionWeek';
import { useFocusEffect } from 'expo-router';

import { useMealTracking } from '@/hooks/useMealTracking';
import { DaySelector } from '@/components/nutrition/DaySelector';
import { DailyNutrition } from '@/components/nutrition/DailyNutrition';
import { MealCard } from '@/components/nutrition/MealCard';
import { MealForm } from '@/components/nutrition/MealForm';
import type { MealFormData } from '@/components/nutrition/MealForm';
import { MacroTargetsForm } from '@/components/nutrition/MacroTargetsForm';
import { NutritionEmptyState } from '@/components/nutrition/NutritionEmptyState';
import { SwipeableRow } from '@/components/ui/SwipeableRow';
import { Skeleton, CardBones } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { Typography } from '@/constants/Typography';
import { Spacing, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { getDaysOfWeek, formatDateKey, canLogMeal, isToday } from '@/utils/mealDates';
import type { MealLog } from '@/db/schema';

export default function NutritionScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  // Date state
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [weekOffset, setWeekOffset] = useState(0);

  const scroll = useRef<ScrollView>(null);
  const selectDay = (date: Date) => {
    setSelectedDate(date);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const changeWeek = (offset: number) => {
    const day = getDaysOfWeek(offset)[(selectedDate.getDay() + 6) % 7];
    setWeekOffset(offset);
    selectDay(canLogMeal(day) ? day : new Date());
  };

  const dateKey = formatDateKey(selectedDate);
  const {
    meals,
    recentMeals,
    targets,
    totals,
    weekSummary,
    loading,
    error,
    addMeal,
    updateMeal,
    deleteMeal,
    updateTargets,
    refetch,
  } = useMealTracking(dateKey, weekOffset);
  // Only the first load shows placeholders; changing day keeps the last meals until the new ones land
  const hasLoadedRef = useRef(false);
  if (!loading) hasLoadedRef.current = true;

  // Modal state
  const [mealFormVisible, setMealFormVisible] = useState(false);
  const [targetsFormVisible, setTargetsFormVisible] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [editingMeal, setEditingMeal] = useState<MealLog | null>(null);
  // A save in progress: its button shows a spinner and can't be tapped twice
  const [saving, setSaving] = useState(false);

  // Refetch on focus; if the day has rolled over since the tab was last open, jump to today
  const lastTodayKey = useRef(formatDateKey(new Date()));
  useFocusEffect(
    useCallback(() => {
      const todayKey = formatDateKey(new Date());
      if (todayKey !== lastTodayKey.current) {
        lastTodayKey.current = todayKey;
        setSelectedDate(new Date());
        setWeekOffset(0);
      }
      refetch();
    }, [refetch])
  );

  const handleAddMeal = () => {
    setEditingMeal(null);
    setMealFormVisible(true);
  };

  const handleEditMeal = (meal: MealLog, duplicate = false) => {
    setDuplicating(duplicate);
    setEditingMeal(meal);
    setMealFormVisible(true);
  };

  const closeMealForm = () => {
    setMealFormVisible(false);
    setDuplicating(false);
    setEditingMeal(null);
  };

  // A failed save keeps the sheet open, with what you typed, and says so
  const handleMealSubmit = async (data: MealFormData, recent = false) => {
    if (saving) return;
    setSaving(true);
    const copyPhoto = recent || (duplicating && !!data.photoFilename && data.photoFilename === editingMeal?.photoFilename);
    const saved = editingMeal && !duplicating
      ? await updateMeal(editingMeal.id, data)
      : await addMeal(data, copyPhoto);
    setSaving(false);
    if (saved) {
      haptics.success();
      closeMealForm();
    } else Alert.alert('Couldn’t save the meal', 'Your entry is still here. Please try again.');
  };

  // Swiping a meal away asks first, the same as deleting a workout in History
  // (SwipeableRow already gave the warning haptic)
  const handleDeleteMeal = (meal: MealLog) => {
    Alert.alert(`Delete ${meal.name}?`, 'This meal and its photo will be removed. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteMeal(meal.id).then(deleted => {
            if (!deleted) Alert.alert('Couldn’t delete the meal', 'It’s still in your log. Please try again.');
          });
        },
      },
    ]);
  };

  const handleTargetsSave = async (newTargets: { calories: number; protein: number; carbs: number; fat: number }) => {
    if (saving) return;
    setSaving(true);
    const saved = await updateTargets(newTargets);
    setSaving(false);
    if (saved) {
      haptics.success();
      setTargetsFormVisible(false);
    } else Alert.alert('Couldn’t save your targets', 'Your numbers are still here. Please try again.');
  };

  const defaultTargets = targets ?? { calories: 2000, protein: 150, carbs: 250, fat: 65 };
  const canLog = canLogMeal(selectedDate);

  return (
    <View style={[styles.container, { backgroundColor: colors.groupedBackground }]}>
      <RNView style={[styles.header, { paddingTop: insets.top + Spacing.sm }]}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">Nutrition</Text>
        {!isToday(selectedDate) && (
          <Pressable style={styles.targetsButton} accessibilityRole="button" onPress={() => { setWeekOffset(0); selectDay(new Date()); }}>
            <Text style={[styles.targetsText, { color: colors.tint }]}>Today</Text>
          </Pressable>
        )}
        <Pressable
          testID="targets-settings"
          onPress={() => setTargetsFormVisible(true)}
          accessibilityLabel="Edit macro targets"
          accessibilityRole="button"
          style={({ pressed }) => [styles.targetsButton, pressed && { opacity: 0.5 }]}
        >
          <Text style={[styles.targetsText, { color: colors.tint }]}>Targets</Text>
        </Pressable>
      </RNView>

      <DaySelector
        selectedDate={selectedDate}
        onSelectDate={selectDay}
        weekOffset={weekOffset}
        onWeekChange={changeWeek}
        weekSummary={weekSummary}
      />

      <ScrollView
        ref={scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <DailyNutrition totals={totals} targets={defaultTargets} />

        {!hasLoadedRef.current ? (
          <Skeleton>
            <CardBones rows={2} />
          </Skeleton>
        ) : error && meals.length === 0 ? (
          // Not "No meals logged": the meals may be there, they just didn't load
          <RNView style={styles.loadError}>
            <Text style={[styles.loadErrorTitle, { color: colors.text }]}>Couldn’t load your meals</Text>
            <Button title="Try Again" variant="secondary" onPress={() => void refetch()} />
          </RNView>
        ) : meals.length === 0 ? (
          <NutritionEmptyState onAdd={canLog ? handleAddMeal : undefined} />
        ) : (
          <RNView style={styles.mealList}>
            {canLog && <Button title="Log a Meal" fullWidth variant="primary" onPress={handleAddMeal} />}
            {meals.map((meal) => (
              <SwipeableRow key={meal.id} onDelete={() => handleDeleteMeal(meal)} deleteLabel={`Delete ${meal.name}`}>
                <MealCard meal={meal} onPress={() => handleEditMeal(meal)} onDuplicate={() => handleEditMeal(meal, true)} />
              </SwipeableRow>
            ))}
          </RNView>
        )}

        {!error && weekSummary.length > 0 && (
          <NutritionWeek days={weekSummary} targets={defaultTargets} selected={dateKey} onSelect={selectDay} />
        )}
      </ScrollView>

      {/* Meal Form Modal */}
      {/* No onRequestClose: iOS keeps these sheets from being swiped away (they bounce back), so
          leaving is always Cancel or Save, which clean up a new photo and can't interrupt a save */}
      <Modal visible={mealFormVisible} animationType="slide" presentationStyle="pageSheet">
        <RNView style={{ flex: 1, backgroundColor: colors.background }}>
          <MealForm
            onSubmit={handleMealSubmit}
            recentMeals={recentMeals}
            duplicating={duplicating}
            dateLabel={isToday(selectedDate) ? 'Today' : selectedDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
            onCancel={closeMealForm}
            loading={saving}
            initialValues={editingMeal ? {
              name: editingMeal.name,
              calories: editingMeal.calories,
              protein: editingMeal.protein,
              carbs: editingMeal.carbs,
              fat: editingMeal.fat,
              photoFilename: editingMeal.photoFilename,
            } : undefined}
          />
        </RNView>
      </Modal>

      {/* Targets Form Modal */}
      <Modal visible={targetsFormVisible} animationType="slide" presentationStyle="pageSheet">
        <RNView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <MacroTargetsForm
            currentTargets={defaultTargets}
            onSave={handleTargetsSave}
            saving={saving}
            onCancel={() => setTargetsFormVisible(false)}
          />
        </RNView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  loadError: { alignItems: 'center', paddingVertical: Spacing.section, gap: Spacing.md },
  loadErrorTitle: { ...Typography.headline },
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
  },
  title: {
    ...Typography.largeTitle,
    flexShrink: 1,
  },
  targetsButton: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.xs,
  },
  targetsText: {
    ...Typography.body,
    fontWeight: '600',
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.xxxl,
  },
  mealList: {
    gap: Layout.cardGap,
  },
  modalContainer: {
    flex: 1,
    paddingTop: Spacing.xl,
  },
});
