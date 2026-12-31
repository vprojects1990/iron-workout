import {UpperGuide} from './UpperGuide';
import { WarmupAction } from './WarmupAction';
import type { WarmTarget } from '@/utils/warmups';
import React, { useRef, useState } from 'react';
import { StyleSheet, View, Pressable } from 'react-native';
import { Text, useColors } from '@/components/Themed';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius, Layout } from '@/constants/Spacing';
import { Ionicons } from '@expo/vector-icons';
import { SetInput, shownWeight } from './SetInput';
import { RestTimer } from './RestTimer';
import { InlineHint } from './InlineHint';
import { SwipeableRow } from '@/components/ui/SwipeableRow';
import type { WorkoutExercise } from '@/types';
import { WeightUnit } from '@/hooks/useSettings';
import { gearChoice,gearLabels } from '@/utils/equipment';
import { getPreferences } from '@/utils/personalisation';
import type { PreviousSet } from '@/db/queries';
import { matchPreviousSets, setLabels } from '@/utils/previousSets';

export type { WorkoutExercise } from '@/types';

interface ExerciseCardProps {
  onWarmups?: (targets: WarmTarget[]) => void;
  nextId?: string;
  nextRef?: React.Ref<View>;
  exercise: WorkoutExercise;
  weightUnit: WeightUnit;
  /** Last session's sets for this exercise, weights in kg (warm-ups flagged). */
  previousSets?: PreviousSet[];
  /**
   * A suggested increase: the line under the name ("↑ Add weight: 82.5 kg (+2.5)"), and the values
   * open working sets start from (kg), when there's a weight to suggest.
   */
  suggestion?: { text: string; prefill: { weight: number; reps: number } | null };
  /** Rate a logged set's effort (reps in reserve, null clears). */
  onSetEffort?: (setNumber: number, rir: number | null) => void;
  /** Make a set a warm-up, or a working set again. */
  onToggleWarmup?: (setNumber: number, isWarmup: boolean) => void;
  onAddSet: () => void;
  /** Remove a swiped set. */
  onRemoveSet: (setNumber: number) => void;
  onCompleteSet: (setNumber: number, reps: number, weight: number) => void;
  /** The logged set (by id) open for correcting, if it's on this card. */
  editingSetId?: string | null;
  onEditSet?: (setId: string | null) => void;
  /** Save a correction to a logged set, weight in the display unit (null: weight unchanged). */
  onUpdateSet?: (setNumber: number, reps: number, weight: number | null) => void;
  onOpenMenu: () => void;
  /** A one-time tip about this card's gestures, shown above its footer. */
  hint?: { text: string; onDismiss: () => void };
  /** The running rest, shown directly under the set it follows (only on that set's card). */
  rest?: {
    afterSetNumber: number;
    seconds: number;
    onAdjust: (deltaSeconds: number) => void;
    onSkip: () => void;
  };
}

/** How far a finger may move and still count as a tap that wakes a dimmed card. */
const TAP_SLOP = 10;

/** Every set is logged and saved: nothing left to do on this card. */
export function isSettled(exercise: WorkoutExercise): boolean {
  return exercise.sets.length > 0 && exercise.sets.every(s => s.completed && s.dbSynced);
}

export function ExerciseCard({
  nextId, nextRef,
  exercise,
  weightUnit,
  previousSets = [],
  onWarmups,
  onAddSet,
  onRemoveSet,
  onCompleteSet,
  editingSetId = null,
  onEditSet,
  onUpdateSet,
  onOpenMenu,
  rest,
  suggestion,
  onSetEffort,
  onToggleWarmup,
  hint,
}: ExerciseCardProps) {
  const colors = useColors();
  const gear = gearChoice(getPreferences().equipment,exercise.exerciseId)?.type ?? exercise.equipment;
  const matched = matchPreviousSets(exercise.sets, previousSets);
  const labels = setLabels(exercise.sets);
  const previous = matched[exercise.sets.findIndex(set => set.id === nextId)];


  // Stage the focus: a finished exercise's sets step back so the one you're on stands out. They
  // stay fully usable, and a tap (not a scroll that starts on the card) brings them back to full
  // strength until the sets change. The header (name, menu) always stays at full strength.
  const setsKey = exercise.sets.map(s => `${s.id}:${s.completed ? 1 : 0}`).join(',');
  const [wokenFor, setWokenFor] = useState<string | null>(null);
  const editingHere = editingSetId !== null && exercise.sets.some(s => s.id === editingSetId);
  const dimmed = isSettled(exercise) && !editingHere && !rest && wokenFor !== setsKey;
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  return (
    <View
      style={[styles.card, { backgroundColor: colors.card, borderColor: colors.separator }]}
      onTouchStart={
        dimmed
          ? e => {
              touchStart.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
            }
          : undefined
      }
      onTouchEnd={
        dimmed
          ? e => {
              const s = touchStart.current;
              touchStart.current = null;
              if (s && Math.abs(e.nativeEvent.pageX - s.x) < TAP_SLOP && Math.abs(e.nativeEvent.pageY - s.y) < TAP_SLOP) {
                setWokenFor(setsKey);
              }
            }
          : undefined
      }
      testID={dimmed ? 'exercise-card-dimmed' : 'exercise-card'}
    >
      <View style={styles.header}>
        <View style={styles.titleBlock}>
          <UpperGuide id={exercise.exerciseId} name={exercise.name}>
          <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
            {exercise.name}
          </Text>
          </UpperGuide>
          <Text style={[styles.meta, { color: colors.textTertiary }]}>
            {gearLabels[gear] ?? gear}
          </Text>
          {previous && (
            <Text style={[styles.meta, { color: colors.textSecondary }]}>
              Last time · {shownWeight(previous.weight, weightUnit)} {weightUnit} × {previous.reps}
            </Text>
          )}
        </View>
        {onWarmups && !exercise.sets.some(s => s.completed) && exercise.sets.some(s => !s.isWarmup) && (
          <WarmupAction exercise={exercise} unit={weightUnit} apply={onWarmups}
            initial={exercise.sets.find(s => !s.isWarmup)?.weight ?? suggestion?.prefill?.weight ??
              previousSets?.find(s => !s.isWarmup)?.weight ?? null} />
        )}
        <Pressable
          onPress={onOpenMenu}
          style={({ pressed }) => [styles.menuButton, pressed && { opacity: 0.5 }]}
          accessibilityRole="button"
          accessibilityLabel={`${exercise.name} options`}
        >
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.textSecondary} />
        </Pressable>
      </View>

      {suggestion ? (
            <Text style={[styles.suggestion, { paddingLeft: Spacing.xs,  color: colors.successText }]} testID="suggestion">
              ↑ {suggestion.text}
            </Text>
          ) : null}

      <View style={dimmed ? styles.dimmed : undefined} testID="exercise-card-body">
        <View style={styles.columns} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Text style={[styles.columnLabel, styles.setColumn, { color: colors.textTertiary }]}>Set</Text>
          <Text style={[styles.columnLabel, styles.flexColumn, { color: colors.textTertiary }]}>
            {weightUnit}
          </Text>
          <Text style={[styles.columnLabel, styles.flexColumn, { color: colors.textTertiary }]}>Reps</Text>
          <View style={styles.actionColumn} />
        </View>
  
        {exercise.sets.map((set, index) => (
          // Keyed by id, not number: after a delete the sets below renumber, and their typed values must move with them
          <React.Fragment key={set.id}>
            {/* Swipe left to delete any set (logged sets too); an exercise always keeps one */}
            <View ref={set.id === nextId ? nextRef : undefined} collapsable={false}>
            <SwipeableRow
              variant="flat"
              itemId={set.id}
              enabled={exercise.sets.length > 1}
              onDelete={() => onRemoveSet(set.setNumber)}
              deleteLabel={`Delete ${exercise.name} ${set.isWarmup ? 'warm-up set' : `set ${labels[index]}`}`}
              style={[styles.swipeRow, { backgroundColor: colors.card }]}
            >
              <SetInput
                showPlates={gear==="barbell" && set.id===exercise.sets.find(s=>!s.completed)?.id}
                set={set}
                weightUnit={weightUnit}
                current={set.id === nextId}
                previousSet={matched[index]}
                label={labels[index]}
                // Only open working sets start from the suggestion; warm-ups keep last time's
                suggested={suggestion?.prefill && !set.isWarmup && !set.completed ? suggestion.prefill : undefined}
                onToggleWarmup={
                  onToggleWarmup && !(set.completed && !set.dbSynced) ? () => onToggleWarmup(set.setNumber, !set.isWarmup) : undefined
                }
                // While this set's rest is running, effort lives in the rest row below (never twice, never above it)
                onSetEffort={onSetEffort && rest?.afterSetNumber !== set.setNumber ? rir => onSetEffort(set.setNumber, rir) : undefined}
                onComplete={(reps, weight) => onCompleteSet(set.setNumber, reps, weight)}
                canEdit={set.dbSynced && !!onUpdateSet}
                editing={editingSetId === set.id}
                onStartEdit={onEditSet ? () => onEditSet(set.id) : undefined}
                onCancelEdit={onEditSet ? () => onEditSet(null) : undefined}
                onUpdate={onUpdateSet ? (reps, weight) => onUpdateSet(set.setNumber, reps, weight) : undefined}
              />
            </SwipeableRow>
            {set.id === nextId && (
              <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 6, bottom: 6, width: 3, borderRadius: 2, backgroundColor: colors.tint }} />
            )}
            </View>
            {rest && rest.afterSetNumber === set.setNumber ? (
              <RestTimer
                seconds={rest.seconds}
                afterSetNumber={rest.afterSetNumber}
                afterSetLabel={set.isWarmup ? 'warm-up set' : `set ${labels[index]}`}
                onAdjust={rest.onAdjust}
                onSkip={rest.onSkip}
                effort={
                  // Once saved (a rating can't attach to a set still being written), and only until rated:
                  // then just the timer stays, unless the set is being edited (tap its tick to change the rating)
                  onSetEffort && set.completed && set.dbSynced && !set.isWarmup && (set.rir == null || editingSetId === set.id)
                    ? { editing: editingSetId === set.id, value: set.rir ?? null, onChange: rir => onSetEffort(set.setNumber, rir), setLabel: `set ${labels[index]}` }
                    : undefined
                }
              />
            ) : null}
          </React.Fragment>
        ))}
  
        {hint ? <InlineHint text={hint.text} onDismiss={hint.onDismiss} /> : null}
        <View style={styles.footer}>
          <Pressable
            onPress={onAddSet}
            style={({ pressed }) => [styles.footerButton, pressed && { opacity: 0.5 }]}
            accessibilityRole="button"
            accessibilityLabel={`Add set to ${exercise.name}`}
          >
            <Ionicons name="add" size={18} color={colors.tint} />
            <Text style={[styles.footerText, { color: colors.tint }]}>Add Set</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  suggestion: {
    ...Typography.footnote,
    marginTop: 4,
    fontWeight: '600',
  },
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
  // A deliberate "done" state, not a disabled one: logged values (navy) stay about 4.5:1 in light
  // mode, lighter labels drop below that. The header never dims
  dimmed: {
    opacity: 0.6,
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
