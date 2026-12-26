import { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  ScrollView,
  Pressable,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { Text, View, useColors } from '@/components/Themed';
import { useRouter, useNavigation } from 'expo-router';
import { useWorkoutMutations } from '@/hooks/useWorkoutTemplates';

import { Ionicons } from '@expo/vector-icons';
import { StepIndicator } from '@/components/wizard/StepIndicator';
import { DayPicker, WorkoutDay } from '@/components/wizard/DayPicker';
import * as Haptics from '@/utils/feedback';
import { Card, Button, Badge, SheetHeader, SheetAction } from '@/components/ui';
import { ExercisePickerModal, EQUIPMENT_LABELS, TargetsSheet } from '@/components/workout';
import { DEFAULT_TARGETS, formatTargets, hasTargets, toSaveRows, type TemplateTargets } from '@/utils/templateTargets';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { logError } from '@/utils/errorLog';

type Exercise = {
  id: string;
  exerciseId: string;
  name: string;
  equipment: string;
} & TemplateTargets;

const WIZARD_STEPS = ['Details', 'Days', 'Exercises'];

export default function CreateSplitScreen() {
  const router = useRouter();
  const colors = useColors();

  const { createFullSplit } = useWorkoutMutations();

  // Step tracking
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Step 1: Split details
  const descriptionRef = useRef<TextInput>(null);
  const [splitName, setSplitName] = useState('');
  const [splitDescription, setSplitDescription] = useState('');

  // Step 2: Workout days
  const [workoutDays, setWorkoutDays] = useState<WorkoutDay[]>([]);

  // Step 3: Exercises per day
  const [dayExercises, setDayExercises] = useState<Map<string, Exercise[]>>(new Map());
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [replacing, setReplacing] = useState<Exercise | null>(null);
  const [showExercisePicker, setShowExercisePicker] = useState(false);

  const [saving, setSaving] = useState(false);

  // Unsaved-work guard: block swipe-to-dismiss and confirm Cancel once anything is entered
  const navigation = useNavigation();
  const isDirty =
    splitName.trim().length > 0 || splitDescription.trim().length > 0 || workoutDays.length > 0;

  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !isDirty });
  }, [navigation, isDirty]);

  const handleCancel = () => {
    if (!isDirty) {
      router.back();
      return;
    }
    Alert.alert('Discard this split?', 'Everything you have entered will be lost.', [
      { text: 'Keep Editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => router.back() },
    ]);
  };

  // Navigation validation
  const canGoToStep2 = splitName.trim().length > 0;
  const canGoToStep3 = workoutDays.length > 0;
  const canSave = workoutDays.every(day => {
    const exercises = dayExercises.get(day.id) || [];
    return exercises.length > 0;
  });

  // Day management
  const handleAddDay = (day: WorkoutDay) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setWorkoutDays([...workoutDays, day]);
    setDayExercises(new Map(dayExercises).set(day.id, []));
  };

  const handleRemoveDay = (dayId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setWorkoutDays(workoutDays.filter(d => d.id !== dayId));
    const newMap = new Map(dayExercises);
    newMap.delete(dayId);
    setDayExercises(newMap);
    if (selectedDayId === dayId) {
      setSelectedDayId(null);
    }
  };

  const [targetsExerciseId, setTargetsExerciseId] = useState<string | null>(null);
  // Bumped on each open so the sheet mounts fresh with that exercise's values (closing keeps its animation)
  const [targetsOpens, setTargetsOpens] = useState(0);
  const openTargets = (id: string) => {
    setTargetsOpens(n => n + 1);
    setTargetsExerciseId(id);
  };
  const targetsExercise =
    selectedDayId && targetsExerciseId
      ? (dayExercises.get(selectedDayId) || []).find(e => e.id === targetsExerciseId) ?? null
      : null;

  const updateTargets = (targets: { targetSets: number; targetRepMin: number; targetRepMax: number }) => {
    if (!selectedDayId || !targetsExerciseId) return;
    const current = dayExercises.get(selectedDayId) || [];
    setDayExercises(
      new Map(dayExercises).set(
        selectedDayId,
        current.map(e => (e.id === targetsExerciseId ? { ...e, ...targets } : e))
      )
    );
    setTargetsExerciseId(null);
  };

  // Exercise management for selected day
  const addExercise = (exercise: { id: string; name: string; equipment: string; primaryMuscle: string }) => {
    if (!selectedDayId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const newExercise: Exercise = {
      id: `exercise-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
      exerciseId: exercise.id,
      name: exercise.name,
      equipment: exercise.equipment,
      ...DEFAULT_TARGETS,
    };

    const currentExercises = dayExercises.get(selectedDayId) || [];
    const next = replacing ? currentExercises.map(row => row.id === replacing.id
      ? { ...row, exerciseId: exercise.id, name: exercise.name, equipment: exercise.equipment }
      : row) : [...currentExercises, newExercise];
    setDayExercises(new Map(dayExercises).set(selectedDayId, next));
    setReplacing(null);
    setShowExercisePicker(false);
  };

  const removeExercise = (exerciseId: string) => {
    if (!selectedDayId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const currentExercises = dayExercises.get(selectedDayId) || [];
    setDayExercises(
      new Map(dayExercises).set(
        selectedDayId,
        currentExercises.filter(e => e.id !== exerciseId)
      )
    );
  };

  // Save the full split
  const handleSave = async () => {
    if (!canSave) {
      // The day tabs already mark days without exercises in amber
      Alert.alert('Add exercises to every day', 'The days marked in amber have no exercises yet.');
      return;
    }

    setSaving(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    try {
      const exerciseInputMap = new Map<string, ReturnType<typeof toSaveRows>>();

      dayExercises.forEach((exercises, dayId) => {
        exerciseInputMap.set(dayId, toSaveRows(exercises));
      });

      await createFullSplit(
        splitName.trim(),
        splitDescription.trim() || undefined,
        workoutDays,
        exerciseInputMap
      );

      router.back();
    } catch (error) {
      Alert.alert('Couldn’t save the split', 'Please try again.');
      logError('save-split', error);
    } finally {
      setSaving(false);
    }
  };

  // Get exercises for selected day
  const selectedDayExercises = selectedDayId ? dayExercises.get(selectedDayId) || [] : [];
  const selectedDay = workoutDays.find(d => d.id === selectedDayId);

  // Auto-select first day when entering step 3
  const handleGoToStep3 = () => {
    Haptics.selectionAsync();
    if (workoutDays.length > 0 && !selectedDayId) {
      const sorted = [...workoutDays].sort((a, b) => a.dayOfWeek - b.dayOfWeek);
      setSelectedDayId(sorted[0].id);
    }
    setCurrentStep(3);
  };

  // Sheet header actions for the current step
  const headerActions = (): { left: SheetAction; right: SheetAction } => {
    const back = (step: 1 | 2): SheetAction => ({
      label: 'Back',
      onPress: () => {
        void Haptics.selectionAsync();
        setCurrentStep(step);
      },
    });
    if (currentStep === 1) {
      return {
        left: { label: 'Cancel', onPress: handleCancel },
        right: {
          label: 'Next',
          emphasis: true,
          disabled: !canGoToStep2,
          onPress: () => {
            void Haptics.selectionAsync();
            setCurrentStep(2);
          },
        },
      };
    }
    if (currentStep === 2) {
      return { left: back(1), right: { label: 'Next', emphasis: true, disabled: !canGoToStep3, onPress: handleGoToStep3 } };
    }
    return {
      left: back(2),
      right: { label: 'Create', emphasis: true, disabled: !canSave, busy: saving, onPress: () => void handleSave() },
    };
  };

  // Render step content
  const renderStepContent = () => {
    if (currentStep === 1) {
      return (
        <>
          <View style={styles.section}>
            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Split Name *</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBackground, color: colors.text }]}
              value={splitName}
              onChangeText={setSplitName}
              placeholder="e.g., Push/Pull/Legs"
              placeholderTextColor={colors.textTertiary}
              accessibilityLabel="Split name, required"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => descriptionRef.current?.focus()}
            />
          </View>

          <View style={styles.section}>
            <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Description (optional)</Text>
            <TextInput
              style={[styles.input, { backgroundColor: colors.inputBackground, color: colors.text }]}
              ref={descriptionRef}
              value={splitDescription}
              onChangeText={setSplitDescription}
              placeholder="e.g., 3-day split for strength"
              placeholderTextColor={colors.textTertiary}
              accessibilityLabel="Description, optional"
              returnKeyType="done"
            />
          </View>
        </>
      );
    } else if (currentStep === 2) {
      return (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Select Workout Days</Text>
          <Text style={[styles.sectionSubtitle, { color: colors.textSecondary }]}>
            Tap a day to add it to your split
          </Text>
          <DayPicker
            workoutDays={workoutDays}
            onAddDay={handleAddDay}
            onRemoveDay={handleRemoveDay}
          />
        </View>
      );
    } else {
      const sortedDays = [...workoutDays].sort((a, b) => a.dayOfWeek - b.dayOfWeek);

      return (
        <>
          {/* Day selector tabs */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.dayTabsContainer, { borderBottomColor: colors.separator }]}
            contentContainerStyle={styles.dayTabsContent}
          >
            {sortedDays.map(day => {
              const isSelected = day.id === selectedDayId;
              const exerciseCount = (dayExercises.get(day.id) || []).length;
              const hasExercises = exerciseCount > 0;

              return (
                <Pressable
                  key={day.id}
                  style={({ pressed }) => [
                    styles.dayTab,
                    { backgroundColor: isSelected ? colors.buttonPrimary : colors.backgroundSecondary },
                    pressed && { opacity: 0.7 },
                  ]}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelectedDayId(day.id);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`${day.displayName}, ${hasExercises ? `${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'}` : 'needs exercises'}`}
                >
                  <Text style={[styles.dayTabText, { color: isSelected ? colors.textOnFill : colors.text }]}>
                    {day.displayName}
                  </Text>
                  <Text
                    style={[
                      styles.dayTabCount,
                      isSelected ? { color: colors.textOnFill, opacity: 0.85 } : { color: hasExercises ? colors.textTertiary : colors.warningText },
                    ]}
                  >
                    {exerciseCount} {exerciseCount === 1 ? 'exercise' : 'exercises'}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Exercise list for selected day */}
          {selectedDay && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>{selectedDay.displayName}</Text>

              {selectedDayExercises.map(exercise => (
                <Card key={exercise.id} variant="filled" style={styles.exerciseCard} padding="md">
                  <View style={styles.exerciseHeader}>
                    <Pressable
                      style={({ pressed }) => [styles.exerciseNameContainer, pressed && { backgroundColor: colors.fillPrimary }]}
                      onPress={() => openTargets(exercise.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`${exercise.name}, ${formatTargets(exercise)}`}
                      accessibilityHint="Edit sets and reps"
                    >
                      <Text style={[styles.exerciseName, { color: colors.text }]}>{exercise.name}</Text>
                      <Text style={[styles.exerciseEquipment, { color: colors.textTertiary }]}>
                        {EQUIPMENT_LABELS[exercise.equipment]}
                      </Text>
                      <Text style={[hasTargets(exercise) ? styles.targets : styles.targetsPrompt, { color: colors.tint }]}>{formatTargets(exercise)}{exercise.restSeconds ? ' · ' + exercise.restSeconds + 's' : ''}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={'Replace ' + exercise.name}
                      style={styles.removeButton} onPress={() => { setReplacing(exercise); setShowExercisePicker(true); }}>
                      <Ionicons name="swap-horizontal" size={21} color={colors.tint} />
                    </Pressable>
                    <Pressable
                      onPress={() => removeExercise(exercise.id)}
                      style={({ pressed }) => [styles.removeButton, pressed && { opacity: 0.5 }]}
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${exercise.name}`}
                    >
                      <Ionicons name="trash-outline" size={20} color={colors.textSecondary} />
                    </Pressable>
                  </View>
                </Card>
              ))}

              <Pressable
                style={({ pressed }) => [styles.addExerciseButton, { backgroundColor: colors.primary + '15' }, pressed && { opacity: 0.7 }]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setShowExercisePicker(true);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Add exercise to ${selectedDay.displayName}`}
              >
                <Ionicons name="add-circle-outline" size={24} color={colors.primary} />
                <Text style={[styles.addExerciseText, { color: colors.primary }]}>Add Exercise</Text>
              </Pressable>
            </View>
          )}
        </>
      );
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <SheetHeader title="New Split" {...headerActions()} />

      {/* Step Indicator */}
      <StepIndicator currentStep={currentStep} steps={WIZARD_STEPS} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={0}
      >
        <ScrollView style={styles.scrollView} keyboardShouldPersistTaps="handled">
          {renderStepContent()}
          <View style={styles.bottomPadding} />
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Exercise Picker Modal */}
      <TargetsSheet
        key={`targets-${targetsOpens}`}
        visible={targetsExercise !== null}
        exerciseName={targetsExercise?.name ?? ''}
        initial={targetsExercise ?? { targetSets: null, targetRepMin: null, targetRepMax: null }}
        onCancel={() => setTargetsExerciseId(null)}
        onDone={updateTargets}
      />

      <ExercisePickerModal
        visible={showExercisePicker}
        title={replacing ? 'Replace ' + replacing.name : 'Add Exercise'}
        similarTo={replacing?.exerciseId ?? null}
        onClose={() => { setReplacing(null); setShowExercisePicker(false); }}
        onSelect={addExercise}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  textDisabled: {
    opacity: 0.4,
  },
  scrollView: {
    flex: 1,
  },
  section: {
    padding: Spacing.xl,
    paddingBottom: 0,
  },
  sectionTitle: {
    ...Typography.title3,
    marginBottom: Spacing.sm,
  },
  sectionSubtitle: {
    ...Typography.subhead,
    marginBottom: Spacing.lg,
  },
  inputLabel: {
    ...Typography.subhead,
    marginBottom: Spacing.sm,
  },
  input: {
    padding: Spacing.md,
    borderRadius: Radius.medium,
    ...Typography.body,
  },
  // Day tabs for step 3
  dayTabsContainer: {
    maxHeight: 80,
    borderBottomWidth: 1,
  },
  dayTabsContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
  },
  dayTab: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.medium,
    marginRight: Spacing.sm,
  },
  dayTabText: {
    ...Typography.subhead,
    fontWeight: '600',
  },
  dayTabCount: {
    ...Typography.caption2,
    marginTop: 2,
  },
  // Exercise card styles
  exerciseCard: {
    marginBottom: Spacing.md,
  },
  exerciseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  exerciseNameContainer: {
    flex: 1,
    marginLeft: -Spacing.xs,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.medium,
  },
  targets: {
    ...TextStyles.numericSmall,
    marginTop: Spacing.xs,
  },
  targetsPrompt: {
    ...Typography.footnote,
    fontWeight: '600',
    marginTop: Spacing.xs,
  },
  exerciseName: {
    ...Typography.headline,
  },
  exerciseEquipment: {
    ...Typography.footnote,
    marginTop: 2,
  },
  removeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing.sm,
  },
  addExerciseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.large,
    padding: Spacing.lg,
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  addExerciseText: {
    ...Typography.headline,
  },
  bottomPadding: {
    height: 100,
  },
});
