import { ExerciseOrder } from '@/components/workout/ExerciseOrder';
import { MUSCLE_LABELS } from '@/constants/Labels';
import { useState, useEffect } from 'react';
import { StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { Text, View, useColors } from '@/components/Themed';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTemplateExercises, useWorkoutMutations } from '@/hooks/useWorkoutTemplates';
import { db } from '@/db';
import { workoutTemplates } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from '@/utils/feedback';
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

  const { exercises: loadedExercises, loading, error } = useTemplateExercises(templateId || null);
  const { replaceTemplateExercises } = useWorkoutMutations();

  const [templateName, setTemplateName] = useState('');
  const [editedExercises, setEditedExercises] = useState<EditableExercise[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [ordering, setOrdering] = useState(false);
  const [replacing, setReplacing] = useState<number | null>(null);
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
    if (!loading && !error && !initialized) {
      setEditedExercises(
        loadedExercises.map((ex, i) => ({
          key: `loaded-${i}-${ex.exerciseId}`,
          exerciseId: ex.exerciseId,
          name: ex.name,
          equipment: ex.equipment,
          primaryMuscle: ex.primaryMuscle,
          restSeconds: ex.restSeconds,
          targetSets: ex.targetSets,
          targetRepMin: ex.targetRepMin,
          targetRepMax: ex.targetRepMax,
        }))
      );
      setInitialized(true);
    }
  }, [loading, error, loadedExercises, initialized]);

  const handleAddExercise = (exercise: { id: string; name: string; equipment: string; primaryMuscle: string }) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (replacing !== null) {
      setEditedExercises(prev => prev.map((ex, i) => i === replacing ? {
        ...ex, exerciseId: exercise.id, name: exercise.name, equipment: exercise.equipment,
        primaryMuscle: exercise.primaryMuscle,
      } : ex));
      setIsDirty(true);
      setReplacing(null);
      setShowPicker(false);
      return;
    }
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
    Alert.alert('Remove ' + editedExercises[index].name + '?',
      'This removes the exercise and its targets from this plan when you save. Logged sets stay in History.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: () => {
          setEditedExercises(prev => prev.filter((_, i) => i !== index));
          setIsDirty(true);
        } },
      ]);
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

  if (error) {
    return (
      <View style={styles.container}>
        <SheetHeader title="Edit Workout" left={{ label: 'Close', onPress: () => router.back() }} />
        <Text style={styles.scrollContent}>Couldn’t load this workout. Reopen it to try again.</Text>
      </View>
    );
  }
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
        {editedExercises.length > 0 && (
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.md, gap: Spacing.sm, backgroundColor: 'transparent' }}>
            <Text style={[Typography.footnote, { flex: 1, color: colors.textSecondary }]}>Tap an exercise to edit sets, reps and rest.</Text>
            {editedExercises.length > 1 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Reorder exercises" onPress={() => setOrdering(true)}
                style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: Spacing.xs }}>
                <Ionicons name="reorder-three" size={22} color={colors.tint} />
                <Text style={{ color: colors.tint }}>Reorder</Text>
              </Pressable>
            )}
          </View>
        )}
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
                  accessibilityHint="Edit sets, reps and rest"
                >
                  <Text style={[styles.exerciseName, { color: colors.text }]}>{exercise.name}</Text>
                  <Text style={[styles.exerciseEquipment, { color: colors.textTertiary }]}>
                    {MUSCLE_LABELS[exercise.primaryMuscle] ?? exercise.primaryMuscle} · {EQUIPMENT_LABELS[exercise.equipment] || exercise.equipment}
                  </Text>
                  <Text style={[hasTargets(exercise) ? styles.targets : styles.targetsPrompt, { color: colors.tint }]}>{formatTargets(exercise)}{exercise.restSeconds ? ' · ' + exercise.restSeconds + 's' : ''}</Text>
                </Pressable>
                <View style={styles.exerciseActions}>
                  <Pressable accessibilityRole="button" accessibilityLabel={'Replace ' + exercise.name}
                    accessibilityHint="Choose another exercise and keep these targets"
                    style={styles.actionButton} onPress={() => { setReplacing(index); setShowPicker(true); }}>
                    <Ionicons name="swap-horizontal" size={21} color={colors.tint} />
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
          accessibilityLabel="Add Exercise"
        >
          <Ionicons name="add-circle-outline" size={24} color={colors.primary} />
          <Text style={[styles.addButtonText, { color: colors.primary }]}>Add Exercise</Text>
        </Pressable>

        <View style={styles.bottomPadding} />
      </ScrollView>

      {ordering && (
        <ExerciseOrder template cards={editedExercises.map(ex => ({ id: ex.key, name: ex.name }))}
          close={() => setOrdering(false)}
          save={ids => {
            const rows = new Map(editedExercises.map(ex => [ex.key, ex]));
            setEditedExercises(ids.map(id => rows.get(id)!));
            setOrdering(false);
            setIsDirty(true);
          }} />
      )}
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
        title={replacing === null ? 'Add Exercise' : 'Replace ' + editedExercises[replacing]?.name}
        similarTo={replacing === null ? null : editedExercises[replacing]?.exerciseId}
        onClose={() => { setReplacing(null); setShowPicker(false); }}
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
