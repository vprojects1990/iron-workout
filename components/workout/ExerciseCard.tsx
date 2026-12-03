import React from 'react';
import { StyleSheet, View, Pressable } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { Ionicons } from '@expo/vector-icons';
import { SetInput } from './SetInput';
import { RestTimer } from './RestTimer';
import { SwipeableRow } from '@/components/ui/SwipeableRow';
import { haptics } from '@/utils/haptics';
import type { WorkoutExercise } from '@/types';
import { WeightUnit } from '@/hooks/useSettings';
import { EQUIPMENT_LABELS } from '@/constants/Labels';

export type { WorkoutExercise } from '@/types';

interface ExerciseCardProps {
  exercise: WorkoutExercise;
  weightUnit: WeightUnit;
  /** Last session's sets for this exercise, weights in kg. */
  previousSets?: { weight: number; reps: number }[];
  onAddSet: () => void;
  onRemoveSet: (setNumber: number) => void;
  onCompleteSet: (setNumber: number, reps: number, weight: number) => void;
  /** The logged set (by id) open for correcting, if it's on this card. */
  editingSetId?: string | null;
  onEditSet?: (setId: string | null) => void;
  /** Save a correction to a logged set, weight in the display unit (null: weight unchanged). */
  onUpdateSet?: (setNumber: number, reps: number, weight: number | null) => void;
  onOpenMenu: () => void;
  /** The running rest, shown directly under the set it follows (only on that set's card). */
  rest?: {
    afterSetNumber: number;
    seconds: number;
    onAdjust: (deltaSeconds: number) => void;
    onSkip: () => void;
  };
}

export function ExerciseCard({
  exercise,
  weightUnit,
  previousSets = [],
  onAddSet,
  onRemoveSet,
  onCompleteSet,
  editingSetId = null,
  onEditSet,
  onUpdateSet,
  onOpenMenu,
  rest,
}: ExerciseCardProps) {
  const colors = useColors();
  const lastSet = exercise.sets[exercise.sets.length - 1];
  const canRemoveLast = exercise.sets.length > 1 && lastSet !== undefined && !lastSet.completed;

  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}>
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {exercise.name}
          </Text>
          <Text style={[styles.meta, { color: colors.textTertiary }]}>
            {EQUIPMENT_LABELS[exercise.equipment as keyof typeof EQUIPMENT_LABELS] ?? exercise.equipment}
          </Text>
        </View>
        <Pressable
          onPress={onOpenMenu}
          style={styles.menuButton}
          accessibilityRole="button"
          accessibilityLabel={`${exercise.name} options`}
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.columns} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text style={[styles.columnLabel, styles.setColumn, { color: colors.textTertiary }]}>SET</Text>
        <Text style={[styles.columnLabel, styles.flexColumn, { color: colors.textTertiary }]}>
          {weightUnit.toUpperCase()}
        </Text>
        <Text style={[styles.columnLabel, styles.flexColumn, { color: colors.textTertiary }]}>REPS</Text>
        <View style={styles.actionColumn} />
      </View>

      {exercise.sets.map((set, index) => (
        // Keyed by id, not number: after a delete the sets below renumber, and their typed values must move with them
        <React.Fragment key={set.id}>
          {/* Swipe left to delete any set (logged sets too); an exercise always keeps one */}
          <SwipeableRow
            variant="flat"
            itemId={set.id}
            enabled={exercise.sets.length > 1}
            onDelete={() => onRemoveSet(set.setNumber)}
            deleteLabel={`Delete ${exercise.name} set ${set.setNumber}`}
            style={[styles.swipeRow, { backgroundColor: colors.card }]}
          >
            <SetInput
              set={set}
              weightUnit={weightUnit}
              previousSet={previousSets[index]}
              onComplete={(reps, weight) => onCompleteSet(set.setNumber, reps, weight)}
              canEdit={set.dbSynced && !!onUpdateSet}
              editing={editingSetId === set.id}
              onStartEdit={onEditSet ? () => onEditSet(set.id) : undefined}
              onCancelEdit={onEditSet ? () => onEditSet(null) : undefined}
              onUpdate={onUpdateSet ? (reps, weight) => onUpdateSet(set.setNumber, reps, weight) : undefined}
            />
          </SwipeableRow>
          {rest && rest.afterSetNumber === set.setNumber ? (
            <RestTimer
              seconds={rest.seconds}
              afterSetNumber={rest.afterSetNumber}
              onAdjust={rest.onAdjust}
              onSkip={rest.onSkip}
            />
          ) : null}
        </React.Fragment>
      ))}

      <View style={styles.footer}>
        <Pressable
          onPress={onAddSet}
          style={styles.footerButton}
          accessibilityRole="button"
          accessibilityLabel={`Add set to ${exercise.name}`}
        >
          <Ionicons name="add" size={18} color={colors.tint} />
          <Text style={[styles.footerText, { color: colors.tint }]}>Add Set</Text>
        </Pressable>
        {canRemoveLast && (
          <Pressable
            onPress={() => {
              haptics.selection();
              onRemoveSet(lastSet.setNumber);
            }}
            style={styles.footerButton}
            accessibilityRole="button"
            accessibilityLabel={`Remove set ${lastSet.setNumber} from ${exercise.name}`}
          >
            <Text style={[styles.footerText, { color: colors.textSecondary }]}>Remove Set</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.large,
    borderWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  titleBlock: {
    flex: 1,
    paddingLeft: Spacing.xs,
  },
  name: {
    ...TextStyles.exerciseName,
  },
  meta: {
    ...Typography.footnote,
    marginTop: Spacing.xxs,
  },
  menuButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -Spacing.sm,
    marginRight: -Spacing.sm,
  },
  columns: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    marginTop: Spacing.sm,
    marginBottom: Spacing.xxs,
  },
  columnLabel: {
    ...TextStyles.statLabel,
    textAlign: 'center',
  },
  setColumn: { width: Layout.setNumberColumn },
  flexColumn: { flex: 1 },
  actionColumn: { width: 44 },
  swipeRow: {
    marginBottom: 0,
    borderRadius: Radius.medium,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 44,
    paddingHorizontal: Spacing.xs,
  },
  footerText: {
    ...Typography.subhead,
    fontWeight: '600',
  },
});

export default ExerciseCard;
