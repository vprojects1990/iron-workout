import { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { Text, View, useColors } from '@/components/Themed';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTemplateExercises, useWorkoutMutations } from '@/hooks/useWorkoutTemplates';
import { db } from '@/db';
import { workoutTemplates } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Card, Badge, SheetHeader, Skeleton, CardBones } from '@/components/ui';
import { ExercisePickerModal, EQUIPMENT_LABELS, TargetsSheet } from '@/components/workout';
import { DEFAULT_TARGETS, formatTargets, hasTargets, toSaveRows, type TemplateTargets } from '@/utils/templateTargets';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { logError } from '@/utils/errorLog';

type EditableExercise = {
  /** A stable row key, made when the row is created: moving or removing rows keeps each card's state with it. */
  key: string;
  exerciseId: string;
  name: string;
  equipment: string;
  primaryMuscle: string;
} & TemplateTargets;

export default function EditTemplateScreen() {
  const { templateId } = useLocalSearchParams<{ templateId: string }>();
  const router = useRouter();
  const colors = useColors();

  const { exercises: loadedExercises, loading } = useTemplateExercises(templateId || null);
  const { replaceTemplateExercises } = useWorkoutMutations();

  const [templateName, setTemplateName] = useState('');
  const [editedExercises, setEditedExercises] = useState<EditableExercise[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const [targetsIndex, setTargetsIndex] = useState<number | null>(null);
  // Bumped on each open so the sheet mounts fresh with that exercise's values (closing keeps its animation)
  const [targetsOpens, setTargetsOpens] = useState(0);
  const openTargets = (index: number) => {
    setTargetsOpens(n => n + 1);
    setTargetsIndex(index);
  };

  // Fetch template name
  useEffect(() => {
    if (!templateId) return;
    (async () => {
      const result = await db
        .select({ name: workoutTemplates.name })
        .from(workoutTemplates)
        .where(eq(workoutTemplates.id, templateId))
        .limit(1);
      if (result.length > 0) {
        setTemplateName(result[0].name);
      }
    })();
  }, [templateId]);

  // Initialize local state from loaded data (once)
  useEffect(() => {
    if (!loading && loadedExercises.length >= 0 && !initialized) {
      setEditedExercises(
        loadedExercises.map((ex, i) => ({
          key: `loaded-${i}-${ex.exerciseId}`,
          exerciseId: ex.exerciseId,
          name: ex.name,
          equipment: ex.equipment,
          primaryMuscle: ex.primaryMuscle,
          targetSets: ex.targetSets,
          targetRepMin: ex.targetRepMin,
          targetRepMax: ex.targetRepMax,
        }))
      );
      setInitialized(true);
    }
  }, [loading, loadedExercises, initialized]);

  const handleAddExercise = (exercise: { id: string; name: string; equipment: string; primaryMuscle: string }) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setEditedExercises([...editedExercises, {
      key: `added-${Date.now()}-${exercise.id}`,
      exerciseId: exercise.id,
      name: exercise.name,
      equipment: exercise.equipment,
      primaryMuscle: exercise.primaryMuscle,
      ...DEFAULT_TARGETS,
    }]);
    setIsDirty(true);
    setShowPicker(false);
  };

  const handleRemoveExercise = (index: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setEditedExercises(editedExercises.filter((_, i) => i !== index));
    setIsDirty(true);
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    Haptics.selectionAsync();
    const updated = [...editedExercises];
    [updated[index - 1], updated[index]] = [updated[index], updated[index - 1]];
    setEditedExercises(updated);
    setIsDirty(true);
  };

  const handleMoveDown = (index: number) => {
    if (index === editedExercises.length - 1) return;
    Haptics.selectionAsync();
    const updated = [...editedExercises];
    [updated[index], updated[index + 1]] = [updated[index + 1], updated[index]];
    setEditedExercises(updated);
    setIsDirty(true);
  };

  const handleSave = async () => {
    if (!templateId) return;
    setSaving(true);
    try {
      await replaceTemplateExercises(
        templateId,
        toSaveRows(editedExercises)
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (error) {
      Alert.alert('Couldn’t save your changes', 'Please try again.');
      logError('save-template', error);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (isDirty) {
      Alert.alert(
        'Discard changes?',
        'You have unsaved changes. Are you sure you want to discard them?',
        [
          { text: 'Keep Editing', style: 'cancel' },
          { text: 'Discard', style: 'destructive', onPress: () => router.back() },
        ]
      );
    } else {
      router.back();
    }
  };

  if (loading || !initialized) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.skeleton}>
          <Skeleton>
            <CardBones header rows={4} />
          </Skeleton>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <SheetHeader
        title={templateName || 'Edit Workout'}
        left={{ label: 'Cancel', onPress: handleCancel }}
        right={{ label: 'Save', emphasis: true, busy: saving, onPress: () => void handleSave() }}
      />

      <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
        {editedExercises.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="barbell-outline" size={48} color={colors.textTertiary} />
            <Text style={[styles.emptyTitle, { color: colors.textSecondary }]}>
              No Exercises
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.textTertiary }]}>
              Add exercises to this workout day
            </Text>
          </View>
        ) : (
          editedExercises.map((exercise, index) => (
            <Card key={exercise.key} variant="filled" style={styles.exerciseCard} padding="md">
              <View style={styles.exerciseRow}>
                <View style={styles.exerciseNumber}>
                  <Text style={[styles.numberText, { color: colors.textTertiary }]}>{index + 1}</Text>
                </View>
                <Pressable
                  style={({ pressed }) => [styles.exerciseInfo, pressed && { backgroundColor: colors.fillPrimary }]}
                  onPress={() => openTargets(index)}
                  accessibilityRole="button"
                  accessibilityLabel={`${exercise.name}, ${formatTargets(exercise)}`}
                  accessibilityHint="Edit sets and reps"
                >
                  <Text style={[styles.exerciseName, { color: colors.text }]}>{exercise.name}</Text>
                  <Text style={[styles.exerciseEquipment, { color: colors.textTertiary }]}>
                    {EQUIPMENT_LABELS[exercise.equipment] || exercise.equipment}
                  </Text>
                  <Text style={[hasTargets(exercise) ? styles.targets : styles.targetsPrompt, { color: colors.tint }]}>{formatTargets(exercise)}</Text>
                </Pressable>
                <View style={styles.exerciseActions}>
                  <Pressable
                    onPress={() => handleMoveUp(index)}
                    style={({ pressed }) => [styles.actionButton, index === 0 && styles.actionDisabled, pressed && { opacity: 0.5 }]}
                    disabled={index === 0}
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${exercise.name} up`}
                  >
                    <Ionicons
                      name="chevron-up"
                      size={20}
                      color={index === 0 ? colors.textTertiary + '40' : colors.textSecondary}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => handleMoveDown(index)}
                    style={({ pressed }) => [styles.actionButton, index === editedExercises.length - 1 && styles.actionDisabled, pressed && { opacity: 0.5 }]}
                    disabled={index === editedExercises.length - 1}
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${exercise.name} down`}
                  >
                    <Ionicons
                      name="chevron-down"
                      size={20}
                      color={index === editedExercises.length - 1 ? colors.textTertiary + '40' : colors.textSecondary}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => handleRemoveExercise(index)}
                    style={({ pressed }) => [styles.actionButton, pressed && { opacity: 0.5 }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${exercise.name}`}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.textSecondary} />
                  </Pressable>
                </View>
              </View>
            </Card>
          ))
        )}

        <Pressable
          style={({ pressed }) => [styles.addButton, { backgroundColor: colors.primary + '15' }, pressed && { opacity: 0.7 }]}
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowPicker(true);
          }}
          accessibilityRole="button"
        >
          <Ionicons name="add-circle-outline" size={24} color={colors.primary} />
          <Text style={[styles.addButtonText, { color: colors.primary }]}>Add Exercise</Text>
        </Pressable>

        <View style={styles.bottomPadding} />
      </ScrollView>

      <TargetsSheet
        key={`targets-${targetsOpens}`}
        visible={targetsIndex !== null}
        exerciseName={targetsIndex !== null ? editedExercises[targetsIndex]?.name ?? '' : ''}
        initial={
          targetsIndex !== null && editedExercises[targetsIndex]
            ? editedExercises[targetsIndex]
            : { targetSets: null, targetRepMin: null, targetRepMax: null }
        }
        onCancel={() => setTargetsIndex(null)}
        onDone={targets => {
          if (targetsIndex === null) return;
          setEditedExercises(prev => prev.map((ex, i) => (i === targetsIndex ? { ...ex, ...targets } : ex)));
          setIsDirty(true);
          setTargetsIndex(null);
        }}
      />

      <ExercisePickerModal
        visible={showPicker}
        onClose={() => setShowPicker(false)}
        onSelect={handleAddExercise}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  skeleton: {
    padding: Spacing.lg,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xxxl,
    gap: Spacing.sm,
  },
  emptyTitle: {
    ...Typography.headline,
    marginTop: Spacing.md,
  },
  emptySubtitle: {
    ...Typography.subhead,
  },
  exerciseCard: {
    marginBottom: Spacing.md,
  },
  exerciseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  exerciseNumber: {
    width: 28,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  numberText: {
    ...Typography.headline,
  },
  exerciseInfo: {
    flex: 1,
    marginLeft: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.medium,
  },
  exerciseName: {
    ...Typography.headline,
  },
  exerciseEquipment: {
    ...Typography.footnote,
    marginTop: Spacing.xxs,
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
  exerciseActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    backgroundColor: 'transparent',
  },
  actionButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionDisabled: {
    opacity: 0.3,
  },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.large,
    padding: Spacing.lg,
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  addButtonText: {
    ...Typography.headline,
  },
  bottomPadding: {
    height: 100,
  },
});
