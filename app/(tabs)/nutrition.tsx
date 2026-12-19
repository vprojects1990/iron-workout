import React, { useState, useCallback, useRef } from 'react';
import { StyleSheet, ScrollView, Pressable, Modal, View as RNView, Alert } from 'react-native';
import { Text, View, useColors } from '@/components/Themed';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';

import { useMealTracking } from '@/hooks/useMealTracking';
import { DaySelector } from '@/components/nutrition/DaySelector';
import { MacroRings } from '@/components/nutrition/MacroRings';
import { MealCard } from '@/components/nutrition/MealCard';
import { MealForm } from '@/components/nutrition/MealForm';
import type { MealFormData } from '@/components/nutrition/MealForm';
import { MacroTargetsForm } from '@/components/nutrition/MacroTargetsForm';
import { NutritionEmptyState } from '@/components/nutrition/NutritionEmptyState';
import { SwipeableRow } from '@/components/ui/SwipeableRow';
import { Skeleton, CardBones } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { Typography } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { haptics } from '@/utils/haptics';
import { formatDateKey, canLogMeal } from '@/utils/mealDates';
import type { MealLog } from '@/db/schema';

export default function NutritionScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();

  // Date state
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [weekOffset, setWeekOffset] = useState(0);

  const dateKey = formatDateKey(selectedDate);
  const {
    meals,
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

  const handleEditMeal = (meal: MealLog) => {
    setEditingMeal(meal);
    setMealFormVisible(true);
  };

  const closeMealForm = () => {
    setMealFormVisible(false);
    setEditingMeal(null);
  };

  // A failed save keeps the sheet open, with what you typed, and says so
  const handleMealSubmit = async (data: MealFormData) => {
    if (saving) return;
    setSaving(true);
    const saved = editingMeal ? await updateMeal(editingMeal.id, data) : await addMeal(data);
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
        onSelectDate={setSelectedDate}
        weekOffset={weekOffset}
        onWeekChange={setWeekOffset}
        weekSummary={weekSummary}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <MacroRings totals={totals} targets={defaultTargets} />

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
            {meals.map((meal) => (
              <SwipeableRow key={meal.id} onDelete={() => handleDeleteMeal(meal)} deleteLabel={`Delete ${meal.name}`}>
                <MealCard meal={meal} onPress={() => handleEditMeal(meal)} />
              </SwipeableRow>
            ))}
          </RNView>
        )}

        {/* Weekly Overview */}
        {weekSummary.length > 0 && (
          <RNView style={[styles.weeklyCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.weeklyTitle, { color: colors.text }]}>Weekly Overview</Text>
            {weekSummary.map((day, index) => (
              <RNView
                key={day.date}
                style={[styles.weeklyRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }]}
              >
                <Text style={[styles.weeklyDay, { color: colors.textSecondary }]}>
                  {new Date(day.date + 'T00:00:00').toLocaleDateString('en-US', { weekday: 'short' })}
                </Text>
                <Text style={[styles.weeklyCals, { color: day.mealCount > 0 ? colors.text : colors.textTertiary }]}>
                  {day.mealCount > 0 ? `${day.totalCalories.toLocaleString('en-US')} kcal` : 'No meals'}
                </Text>
                <Text
                  style={[
                    styles.weeklyStatus,
                    {
                      color:
                        day.status === 'on-target' ? colors.successText
                          : day.status === 'over' ? colors.warningText
                          : colors.textTertiary,
                    },
                  ]}
                >
                  {day.status === 'on-target' ? 'On target'
                    : day.status === 'close' ? 'Close'
                    : day.status === 'over' ? 'Over'
                    : day.status === 'off-target' ? 'Under'
                    : ''}
                </Text>
              </RNView>
            ))}
          </RNView>
        )}
      </ScrollView>

      {/* Empty days already have a labelled Log a Meal action. */}
      {canLog && meals.length > 0 && (
        <Pressable
          testID="fab-add-meal"
          onPress={handleAddMeal}
          accessibilityLabel="Add meal"
          accessibilityRole="button"
          style={({ pressed }) => [styles.fab, { backgroundColor: colors.buttonPrimary, bottom: Spacing.lg }, pressed && { opacity: 0.7 }]}
        >
          <Ionicons name="add" size={28} color={colors.textOnFill} />
        </Pressable>
      )}

      {/* Meal Form Modal */}
      {/* No onRequestClose: iOS keeps these sheets from being swiped away (they bounce back), so
          leaving is always Cancel or Save, which clean up a new photo and can't interrupt a save */}
      <Modal visible={mealFormVisible} animationType="slide" presentationStyle="pageSheet">
        <RNView style={{ flex: 1, backgroundColor: colors.background }}>
          <MealForm
            onSubmit={handleMealSubmit}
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
    paddingBottom: Layout.fabClearance,
  },
  mealList: {
    gap: Layout.cardGap,
  },
  weeklyCard: {
    marginTop: Layout.sectionGap,
    padding: Spacing.lg,
    borderRadius: Radius.large,
  },
  weeklyTitle: {
    ...Typography.title3,
    marginBottom: Spacing.md,
  },
  weeklyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: Layout.listItemMinHeight,
    paddingVertical: Spacing.sm,
  },
  weeklyDay: {
    ...Typography.subhead,
    width: 40,
  },
  weeklyCals: {
    ...Typography.subhead,
    fontVariant: ['tabular-nums'],
    flex: 1,
    textAlign: 'right',
    marginRight: Spacing.md,
  },
  weeklyStatus: {
    ...Typography.footnote,
    fontWeight: '600',
    width: 72,
    textAlign: 'right',
  },
  fab: {
    position: 'absolute',
    right: Spacing.lg,
    width: Layout.fabSize,
    height: Layout.fabSize,
    borderRadius: Layout.fabSize / 2,
    alignItems: 'center',
    justifyContent: 'center',
    // Flat like every other surface (DESIGN.md): the solid tint fill is what makes it stand out
  },
  modalContainer: {
    flex: 1,
    paddingTop: Spacing.xl,
  },
});
