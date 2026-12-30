import { GearSelector } from '@/components/workout/GearSelector';
import { originalLift } from '@/contexts/exerciseReplace';
import {useSyncExternalStore} from 'react';
import {getPreferences, subscribePreferences} from '@/utils/personalisation';
import { FinishTrend } from '@/components/workout/FinishTrend';
import { useState, useEffect, useRef } from 'react';
import { StyleSheet, ScrollView, Pressable, Modal, KeyboardAvoidingView, View as RNView, Alert, Keyboard } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, View, useColors } from '@/components/Themed';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTemplateExercises } from '@/hooks/useWorkoutTemplates';
import { useNextSessionProgress } from '@/hooks/useNextSessionProgress';
import { DEFAULT_REP_MAX, suggestNextWeight } from '@/utils/progression';
import { ExercisePickerModal, ExerciseCard } from '@/components/workout';
import { useSettings, convertToKg, convertWeight, WeightUnit } from '@/hooks/useSettings';
import { useActiveWorkoutContext, WorkoutExercise, type RemovedSet } from '@/contexts/ActiveWorkoutContext';
import { Ionicons } from '@expo/vector-icons';
import { db } from '@/db';
import { workoutTemplates } from '@/db/schema';
import { fetchLastSessionSets, fetchPreviousBests, fetchTemplateSchedule, type PreviousSet } from '@/db/queries';
import { findNextWorkout, formatNextWorkout } from '@/utils/nextWorkout';
import { eq } from 'drizzle-orm';
import * as Haptics from '@/utils/feedback';
import { Audio } from 'expo-av';
import { Button, SegmentedControl, Skeleton, Bone, CardBones, Toast, useToast, TOAST_SPACE } from '@/components/ui';
import { Typography, TextStyles } from '@/constants/Typography';
import { Spacing, Radius } from '@/constants/Spacing';
import { logError } from '@/utils/errorLog';
import { REST_OPTIONS } from '@/constants/Training';
import { loadExercisePreferencesSafe, saveExercisePreference, toExerciseSettings } from '@/db/exercisePreferences';
import { startingRows } from '@/utils/templateTargets';
import { detectPR, e1rm, roundHalf, type Bests, type PRKind } from '@/utils/records';
import { PRCelebration } from '@/components/animations/PRCelebration';
import { PulseConfirm } from '@/components/animations/PulseConfirm';
import { ExerciseOrder } from '@/components/workout/ExerciseOrder';
import { nextOpenSet, remainingMinutes } from '@/utils/workoutFlow';
import { WorkoutProgress } from '@/components/workout/WorkoutProgress';
import { SummaryHighlights } from '@/components/workout/SummaryHighlights';
import { isSettled } from '@/components/workout/ExerciseCard';
import { pickHint, HINT_TEXT } from '@/utils/workoutHints';
import { workingSetProgress, sessionRecords, volumeComparison, type SessionRecord, type VolumeComparison } from '@/utils/sessionSummary';
import { buildRestInfo } from '@/utils/restActivityInfo';
import { resolveRestAnchor, adjustAnchorAfterSetDelete, anchorAfterUndo, type RestAnchor } from '@/utils/restAnchor';

/** Route id used by "Start Empty Workout": a session with no template. */
const EMPTY_WORKOUT_ID = 'empty';


type PreviousSets = Map<string, PreviousSet[]>;

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return mins + ':' + secs.toString().padStart(2, '0');
}

function newSetId(index: number) {
  return `pending-${Date.now()}-${index}-${Math.random().toString(36).substring(2, 7)}`;
}

export default function ActiveWorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isEmptyWorkout = id === EMPTY_WORKOUT_ID;
  const templateId = isEmptyWorkout ? null : id || null;
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { exercises: templateExercises, loading: exercisesLoading, refetch: reloadTemplate } = useTemplateExercises(templateId);
  const { settings, markHintSeen, loading: settingsLoading, error: settingsError } = useSettings();

  const {
    activeWorkout,
    reorderExercises,
    hasActiveWorkout,
    isLoading: contextLoading,
    elapsedSeconds,
    restSeconds,
    startWorkout,
    completeSet: contextCompleteSet,
    applyWarmups,
    addSet: contextAddSet,
    removeSet: contextRemoveSet,
    restoreSet: contextRestoreSet,
    updateSet: contextUpdateSet,
    setEffort: contextSetEffort,
    setWarmup: contextSetWarmup,
    addExercise: contextAddExercise,
    removeExercise: contextRemoveExercise,
    replaceExercise: contextReplaceExercise,
    updateExerciseSettings: contextUpdateExerciseSettings,
    completeWorkout: contextCompleteWorkout,
    abandonWorkout,
    startRestTimer,
    dismissRestTimer,
    adjustRestTimer,
  } = useActiveWorkoutContext();

  const [isComplete, setIsComplete] = useState(false);
  const [showExercisePicker, setShowExercisePicker] = useState(false);
  const [activeExerciseMenu, setActiveExerciseMenu] = useState<string | null>(null);
  // The exercise card the picker is replacing (null: the picker adds). Kept after closing so the
  // title doesn't change while the sheet slides away.
  const [swapScope, setSwapScope] = useState<'today' | 'plan'>('today');
  const [replaceTarget, setReplaceTarget] = useState<{ id: string; name: string; exerciseId: string } | null>(null);
  // Replace waits for the options sheet to finish closing: iOS can't present two modals at once
  const pendingReplaceRef = useRef<string | null>(null);
  const [ordering, setOrdering] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const nextRow = useRef<RNView>(null);
  const scrollY = useRef(0);
  const [follow, setFollow] = useState<{ card: string } | null>(null);
  const next = nextOpenSet(activeWorkout?.exercises ?? [], follow?.card);
  useEffect(() => {
    if (!follow) return;
    // Wait for the inline rest control to lay out. Leave room above the next row for it.
    const frame = requestAnimationFrame(() => {
      const viewport = scroll.current;
      if (!viewport) return;
      viewport.getNativeScrollRef()?.measureInWindow((_, top, __, height) => {
        nextRow.current?.measureInWindow((_, y, __, rowHeight) => {
          if (height && rowHeight && (y < top || y + rowHeight > top + height - 24)) {
            viewport.scrollTo({ y: Math.max(0, scrollY.current + y - top - height * 0.55), animated: true });
          }
        });
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [follow]);

  // The logged set (by row id) open for correcting; one at a time across the workout
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);
  // Which set the running rest follows: the timer shows directly under it
  const [restAnchor, setRestAnchor] = useState<RestAnchor | null>(null);
  // "Set 3 deleted · Undo" (one at a time; a new one replaces it)
  const { toast, show: showToast, hide: hideToast } = useToast();
  const [previousBests, setPreviousBests] = useState<Map<string, Bests> | null>(null);
  const [celebration, setCelebration] = useState<{
    /** Each PR mounts its own card, so it gets its own haptic, announcement and timer. */
    id: number;
    kind: PRKind;
    exerciseName: string;
    value: number;
    previous: number;
    unit: WeightUnit;
  } | null>(null);
  const [summary, setSummary] = useState<{
    sessionId?: string;
    exercises: number;
    sets: number;
    seconds: number;
    next: { next: string; rest: string | null } | null;
    records: SessionRecord[];
    comparison: VolumeComparison | null;
    /** Each exercise's display unit, for its record. */
    units: Map<string, WeightUnit>;
  } | null>(null);
  const [previousSets, setPreviousSets] = useState<PreviousSets>(new Map());
  // Each lift's progress against this workout's targets, for suggested increases
  const { progress: nextProgress } = useNextSessionProgress(activeWorkout?.templateId ?? null);
  const startingRef = useRef(false);
  const conflictShownRef = useRef(false);

  const soundRef = useRef<Audio.Sound | null>(null);
  useSyncExternalStore(subscribePreferences, getPreferences);
  const weightUnit = settings.weightUnit as WeightUnit;
  const defaultRestSeconds = settings.defaultRestSeconds;

  // Initialize the workout (template or empty) unless one is already active
  useEffect(() => {
    if (contextLoading || initialized) return;
    if (!isEmptyWorkout && exercisesLoading) return;

    if (hasActiveWorkout) {
      setInitialized(true);
      // A different workout is already running: say so instead of silently showing it
      const runningOther = activeWorkout && activeWorkout.templateId !== templateId;
      if (runningOther && !conflictShownRef.current) {
        conflictShownRef.current = true;
        Alert.alert(
          `${activeWorkout.templateName} is in progress`,
          'Finish or discard it before starting another workout.',
          [
            { text: `Resume ${activeWorkout.templateName}`, style: 'cancel' },
            {
              text: 'Discard and Start New',
              style: 'destructive',
              onPress: async () => {
                try {
                  await abandonWorkout();
                  startingRef.current = false;
                  setInitialized(false);
                } catch (e) {
                  logError('discard-workout', e);
                  Alert.alert('Couldn’t discard workout', 'Please try again.');
                }
              },
            },
          ]
        );
      }
      return;
    }

    // Guard against the effect re-running while the session is being created
    if (startingRef.current) return;
    startingRef.current = true;

    const init = async () => {
      try {
        if (isEmptyWorkout || !templateId) {
          await startWorkout(null, 'Empty Workout', []);
        } else {
          const nameRow = await db
            .select({ name: workoutTemplates.name })
            .from(workoutTemplates)
            .where(eq(workoutTemplates.id, templateId))
            .limit(1);
          // Start each exercise with its target sets (else as many as last time, at least one)
          // and its remembered rest and unit
          const ids = templateExercises.map(ex => ex.exerciseId);
          const previous = fetchLastSessionSets(ids);
          setPreviousSets(previous);
          const prefs = loadExercisePreferencesSafe(ids, e => logError('load-exercise-preferences', e));
          const initialExercises: WorkoutExercise[] = templateExercises.map((ex, exIndex) => {
            // New sessions start with working sets only.
            const { working: setCount } = startingRows(ex.targetSets, previous.get(ex.exerciseId) ?? []);
            return {
              id: `${ex.exerciseId}-${Date.now()}-${exIndex}`,
              exerciseId: ex.exerciseId,
              name: ex.name,
              equipment: ex.equipment,
              sets: Array.from({ length: setCount }, (_, i) => ({
                id: newSetId(exIndex * 100 + i),
                setNumber: i + 1,
                reps: null,
                weight: null,
                completed: false,
                dbSynced: false,
                isWarmup: false,
                rir: null,
              })),
              settings: {
                ...toExerciseSettings(prefs.get(ex.exerciseId)),
                ...(ex.restSeconds != null ? { restSecondsOverride: ex.restSeconds } : {}),
              },
            };
          });
          await startWorkout(templateId, nameRow[0]?.name ?? 'Workout', initialExercises);
        }
        setInitialized(true);
      } catch (e) {
        startingRef.current = false;
        logError('start-workout', e);
        Alert.alert('Couldn’t start workout', 'Please try again.');
        router.back();
      }
    };
    void init();
  }, [contextLoading, exercisesLoading, initialized, hasActiveWorkout, activeWorkout, isEmptyWorkout, templateId, templateExercises, startWorkout, abandonWorkout, router]);

  // Last session's sets per exercise, for placeholders and one-tap logging.
  // Reloaded when the exercise list changes (e.g. an exercise is added mid-workout).
  const sessionId = activeWorkout?.sessionId;
  const exerciseIdsKey = activeWorkout?.exercises.map(e => e.exerciseId).join(',') ?? '';
  useEffect(() => {
    if (!sessionId || exerciseIdsKey === '') return;
    const ids = exerciseIdsKey.split(',');
    try {
      setPreviousSets(fetchLastSessionSets(ids, sessionId));
    } catch (e) {
      logError('load-previous-sets', e);
    }
    // Bests from earlier completed workouts, for PRs
    try {
      setPreviousBests(fetchPreviousBests(ids, { excludeSessionId: sessionId }));
    } catch (e) {
      logError('load-previous-bests', e);
    }
  }, [exerciseIdsKey, sessionId]);

  // Rest-complete sound
  useEffect(() => {
    const loadSound = async () => {
      const { sound } = await Audio.Sound.createAsync(require('@/assets/sounds/timer-complete.mp3'));
      soundRef.current = sound;
    };
    void loadSound().catch(e => logError('load-sound', e));
    return () => {
      void soundRef.current?.unloadAsync();
    };
  }, []);

  useEffect(() => {
    if (restSeconds === 0) {
      if (getPreferences().timerSound) void soundRef.current?.replayAsync().catch(e => logError('timer-sound', e));
      void Haptics.timerAlert();
    }
  }, [restSeconds]);

  const handleClose = () => {
    Alert.alert(
      'Leave Workout?',
      'Your progress is saved. You can resume later from the Workout tab.',
      [
        { text: 'Keep Going', style: 'cancel' },
        { text: 'Save & Exit', onPress: () => router.back() },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: async () => {
            try {
              await abandonWorkout();
              router.back();
            } catch (e) {
              logError('discard-workout', e);
              Alert.alert('Couldn’t discard workout', 'Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleAddExercise = (exercise: { id: string; name: string; equipment: string; primaryMuscle: string }) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    contextAddExercise({ exerciseId: exercise.id, name: exercise.name, equipment: exercise.equipment });
    setShowExercisePicker(false);
  };

  const handleStartReplace = (exerciseInstanceId: string) => {
    pendingReplaceRef.current = exerciseInstanceId;
    setActiveExerciseMenu(null);
  };

  const handleMenuDismissed = () => {
    const pending = pendingReplaceRef.current;
    pendingReplaceRef.current = null;
    const card = pending ? activeWorkout?.exercises.find(e => e.id === pending) : undefined;
    if (!card) return;
    setSwapScope('today');
    setReplaceTarget({ id: card.id, name: card.name, exerciseId: card.exerciseId });
    setShowExercisePicker(true);
  };

  const slot = replaceTarget && activeWorkout?.templateId === templateId && activeWorkout
    ? templateExercises.find(row => row.exerciseId === originalLift(activeWorkout.exerciseSwaps, replaceTarget.exerciseId))
    : undefined;
  const handleReplaceExercise = async (exercise: { id: string; name: string; equipment: string }) => {
    const target = replaceTarget;
    if (!target) return;
    try {
      // 'same-exercise' and 'not-found' (a second tap after the swap) just close the picker
      const permanent = swapScope === 'plan' && slot;
      if (permanent && templateExercises.some(row => row.id !== slot.id && row.exerciseId === exercise.id)) {
        Alert.alert('Already in the plan', 'Choose another exercise or use Today only.');
        return;
      }
      const result = await contextReplaceExercise(target.id, {
        exerciseId: exercise.id, name: exercise.name, equipment: exercise.equipment,
      }, permanent ? slot.id : undefined);
      if (result === 'already-present') {
        Alert.alert('Already in this workout', `${exercise.name} is already in this workout. Pick a different exercise.`);
        return;
      }
      if (result === 'has-logged-sets') {
        Alert.alert('Can’t replace', 'Replace is available before the first set is logged.');
      } else if (result === 'ok') {
        if (permanent) reloadTemplate();
        showToast(permanent ? 'Workout and plan updated' : 'Replaced for today');
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
      setShowExercisePicker(false);
    } catch {
      Alert.alert('Couldn’t replace exercise', 'Nothing was changed. Please try again.');
    }
  };

  const handleRemoveExercise = (exerciseId: string) => {
    const exercise = activeWorkout?.exercises.find(e => e.id === exerciseId);
    const logged = exercise?.sets.filter(s => s.completed).length ?? 0;
    Alert.alert(
      `Remove ${exercise?.name ?? 'exercise'}?`,
      logged > 0
        ? `${logged} logged ${logged === 1 ? 'set' : 'sets'} will be removed from this workout.`
        : 'It will be removed from this workout.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            setActiveExerciseMenu(null);
            // Check where the timer is before the card goes (it may be on the fallback set)
            const shown = resolveRestAnchor(activeWorkout?.exercises ?? [], restAnchor);
            try {
              if (contextRemoveExercise(exerciseId) === 'saving') {
                Alert.alert('Still saving a set', 'Try removing this exercise again in a moment.');
                return;
              }
            } catch (e) {
              logError('remove-exercise', e);
              Alert.alert('Couldn’t remove exercise', 'Its sets are still saved. Please try again.');
              return;
            }
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            // The rest was shown under this exercise's set: don't leave it running with nowhere to show
            if (shown?.exerciseInstanceId === exerciseId) {
              dismissRestTimer();
              setRestAnchor(null);
            }
          },
        },
      ]
    );
  };

  // Swipe-delete or Remove Set. Logged sets are deleted from the database too.
  const handleRemoveSet = async (exerciseInstanceId: string, setNumber: number) => {
    const exercise = activeWorkout?.exercises.find(e => e.id === exerciseInstanceId);
    if (!exercise || exercise.sets.length <= 1) return;
    Keyboard.dismiss();
    const savedAnchor = restAnchor;
    // The timer is keyed by set number: keep it under the same set as the ones below move up
    const shown = restSeconds !== null && restSeconds > 0 ? resolveRestAnchor(activeWorkout?.exercises ?? [], restAnchor) : null;
    const next = adjustAnchorAfterSetDelete(shown, exerciseInstanceId, setNumber);
    const endsRest = shown !== null && next === null;
    if (endsRest) {
      dismissRestTimer();
      setRestAnchor(null);
    } else if (next !== shown) {
      setRestAnchor(next);
    }
    let removed: RemovedSet | null;
    try {
      removed = await contextRemoveSet(exerciseInstanceId, setNumber);
    } catch {
      // The set is back where it was; so is the timer's place (a rest that was ended stays ended)
      if (!endsRest) setRestAnchor(savedAnchor);
      Alert.alert('Couldn’t delete set', 'The set is still saved. Please try again.');
      return;
    }
    if (!removed) return;
    const undo = removed;
    showToast(`Set ${setNumber} deleted`, {
      label: 'Undo',
      onPress: () => void handleUndoRemoveSet(undo, next !== shown && !endsRest ? { moved: next, saved: savedAnchor } : null),
    });
  };

  // Put a deleted set back, and the rest timer under the same set as before (a rest the delete
  // ended stays ended). Only onto the state the delete left: the context refuses otherwise.
  const handleUndoRemoveSet = async (removed: RemovedSet, anchor: { moved: RestAnchor | null; saved: RestAnchor | null } | null) => {
    let result: 'restored' | 'changed' | 'ended';
    try {
      result = await contextRestoreSet(removed);
    } catch {
      Alert.alert('Couldn’t undo', 'The set is still deleted. Please try again.');
      return;
    }
    if (result === 'changed') {
      Alert.alert('Couldn’t undo', 'That exercise has changed since the set was deleted.');
      return;
    }
    if (result === 'ended') return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (anchor) setRestAnchor(cur => anchorAfterUndo(cur, anchor.moved, anchor.saved));
  };

  // Remember the choice for future workouts; the current workout already has it
  const remember = (exerciseId: string, patch: { restSeconds?: number | null; weightUnit?: WeightUnit | null }) => {
    try {
      saveExercisePreference(exerciseId, patch);
    } catch (e) {
      logError('save-exercise-preference', e);
    }
  };

  // Correct a logged set. No rest timer, haptic or PR celebration: those belong to logging it
  const handleUpdateSet = async (exercise: WorkoutExercise, setNumber: number, reps: number, weight: number | null) => {
    const unit = exercise.settings.weightUnitOverride ?? weightUnit;
    try {
      await contextUpdateSet(exercise.id, setNumber, reps, weight === null ? null : convertToKg(weight, unit));
      setEditingSetId(null);
    } catch {
      // The context has logged it
      Alert.alert('Couldn’t save the change', 'Please try again.');
    }
  };

  const handleSetEffort = async (exercise: WorkoutExercise, setNumber: number, rir: number | null) => {
    try {
      await contextSetEffort(exercise.id, setNumber, rir);
    } catch {
      Alert.alert('Couldn’t save how hard it was', 'Please try again.');
    }
  };

  const handleToggleWarmup = async (exercise: WorkoutExercise, setNumber: number, isWarmup: boolean) => {
    try {
      await contextSetWarmup(exercise.id, setNumber, isWarmup);
    } catch {
      Alert.alert('Couldn’t change the set', 'Please try again.');
    }
  };

  const handleCompleteSet = async (exercise: WorkoutExercise, setNumber: number, reps: number, weight: number) => {
    setEditingSetId(null);
    const unit = exercise.settings.weightUnitOverride ?? weightUnit;

    const weightKg = convertToKg(weight, unit);

    // PR check against earlier workouts and this workout's sets so far (all cards of this
    // exercise). A warm-up never sets a record, and doesn't count towards one.
    const isWarmup = !!exercise.sets.find(s => s.setNumber === setNumber)?.isWarmup;
    const rest = isWarmup ? 60 : exercise.settings.restSecondsOverride ?? defaultRestSeconds;
    const previous = previousBests?.get(exercise.exerciseId) ?? null;
    const soFar = (activeWorkout?.exercises ?? [])
      .filter(e => e.exerciseId === exercise.exerciseId)
      .flatMap(e => e.sets.filter(s => s.completed && !s.isWarmup && s.weight != null && s.reps != null))
      .map(s => ({ weight: s.weight as number, reps: s.reps as number }));
    const pr = isWarmup ? null : detectPR({ weight: weightKg, reps }, previous, soFar);

    // The celebration has its own haptic; don't stack two
    if (!pr) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    try {
      await contextCompleteSet(exercise.id, setNumber, reps, weightKg, getPreferences().autoRest ? rest : null);
      setFollow({ card: exercise.id });
      if (getPreferences().autoRest) {
        setRestAnchor({ exerciseInstanceId: exercise.id, setNumber });
        startRestTimer(
          rest,
          exercises =>
            buildRestInfo(exercises, exercise.id, setNumber, previousSets, (kg, ex) => {
              const exUnit = ex.settings.weightUnitOverride ?? weightUnit;
              // kg logged in lbs is stored to 3 decimals; one decimal is plenty on the Lock Screen
              return `${Math.round(convertWeight(kg, exUnit) * 10) / 10} ${exUnit}`;
            })
        );
      }
      if (pr && previous) {
        setCelebration({
          id: Date.now(),
          kind: pr,
          exerciseName: exercise.name,
          unit,
          value: pr === 'weight' ? weight : roundHalf(e1rm(weight, reps) ?? weight),
          previous: pr === 'weight' ? convertWeight(previous.maxWeight, unit) : roundHalf(convertWeight(previous.maxE1rm, unit)),
        });
      }
    } catch (e) {
      logError('save-set', e);
      Alert.alert('Couldn’t save set', 'Please try logging it again.');
    }
  };

  const finishWorkout = async () => {
    // Snapshot the summary first: completing clears the active workout
    const exercises = activeWorkout?.exercises ?? [];
    setSummary({
      sessionId:activeWorkout?.sessionId,
      // Count each performed lift once, even when it appears on multiple cards.
      exercises: new Set(exercises.filter(ex => ex.sets.some(s => s.completed && !s.isWarmup)).map(ex => ex.exerciseId)).size,
      // Working sets only: warm-ups are logged but not counted
      sets: exercises.reduce((acc, ex) => acc + ex.sets.filter(s => s.completed && !s.isWarmup).length, 0),
      seconds: elapsedSeconds,
      next: nextWorkoutNote(activeWorkout?.templateId ?? null),
      // The best moments, for the last screen (peak-end). Derived from the logged sets, so a
      // corrected or deleted set is reflected
      records: sessionRecords(exercises, previousBests).map(record => {
        const best = previousBests?.get(record.exerciseId);
        return { ...record, previousKg: record.kind === 'weight' ? best?.maxWeight : best?.maxE1rm };
      }),
      comparison: volumeComparison(exercises, previousSets),
      // An exercise on two cards shows its record in the first card's unit
      units: new Map([...exercises].reverse().map(ex => [ex.exerciseId, (ex.settings.weightUnitOverride ?? weightUnit) as WeightUnit])),
    });
    try {
      await contextCompleteWorkout();
      if (getPreferences().completionSound) void soundRef.current?.replayAsync().catch(e => logError('finish-sound', e));
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setIsComplete(true);
    } catch (e) {
      setSummary(null);
      logError('finish-workout', e);
      Alert.alert('Couldn’t finish workout', 'Your sets are still saved. Try Finish again.');
    }
  };

  /** "Next: Upper, Thursday" from the split's weekdays; never blocks finishing. */
  const nextWorkoutNote = (templateId: string | null) => {
    try {
      const next = findNextWorkout(fetchTemplateSchedule(), templateId, new Date());
      return next ? formatNextWorkout(next) : null;
    } catch (e) {
      logError('next-workout', e);
      return null;
    }
  };

  const handleFinish = () => {
    const sets = activeWorkout?.exercises.flatMap(e => e.sets) ?? [];
    const done = sets.filter(s => s.completed).length;
    const remaining = sets.length - done;
    const message = done === 0
      ? 'No sets have been logged yet.'
      : remaining > 0
        ? `${remaining} ${remaining === 1 ? 'set hasn’t' : 'sets haven’t'} been logged.`
        : `${done} ${done === 1 ? 'set' : 'sets'} logged.`;
    Alert.alert('Finish Workout?', message, [
      { text: 'Keep Going', style: 'cancel' },
      { text: 'Finish', onPress: () => void finishWorkout() },
    ]);
  };

  /**
   * "↑ Add weight: 82.5 kg (+2.5)" for a lift that reached the top of its range on every set last
   * time (judged against this workout's targets), with the values its open working sets start
   * from. Bodyweight lifts get "Add reps" and no pre-filled values.
   */
  const suggestionFor = (exercise: WorkoutExercise) => {
    const p = nextProgress.find(x => x.exerciseId === exercise.exerciseId);
    if (!p || p.currentWeight === null) return undefined;
    const unit = exercise.settings.weightUnitOverride ?? weightUnit;
    const top = p.targetRepMax ?? DEFAULT_REP_MAX;
    if (!p.readyToIncrease) {
      const lowest = Math.min(...p.lastSessionReps);
      if (!(lowest > 0 && lowest < top)) return undefined;
      const load = p.currentWeight > 0 ? convertWeight(p.currentWeight, unit) + ' ' + unit + ' × ' : '';
      return { text: `Aim for ${load}${lowest + 1} reps on your ${lowest}-rep set`, prefill: null };
    }
    const next = suggestNextWeight(p.currentWeight, exercise.equipment, unit, p.exerciseId);
    if (!next) return { text: `Reached ${top} reps · Try one more rep`, prefill: null };
    const reps = p.targetRepMin ?? Math.min(8, top);
    return {
      text: `Target · ${next.display} ${unit} × ${reps}\nReached ${top} reps on every top set`,
      // The bottom of the range; without one, 8 (or the top, if the range ends below 8)
      prefill: { weight: next.kg, reps },
    };
  };

  const menuExercise = activeWorkout?.exercises.find(e => e.id === activeExerciseMenu);
  const menuLast = menuExercise?.sets[menuExercise.sets.length - 1];
  const menuHasLogged = menuExercise?.sets.some(s => s.completed) ?? false;

  if (!initialized || contextLoading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background }]}>
        {/* Shaped like the session: header, then exercise cards with their set rows */}
        <Skeleton style={[styles.skeleton, { paddingTop: insets.top + Spacing.sm }]}>
          <Bone width="55%" height={28} radius={Radius.small} />
          <CardBones header rows={3} />
          <CardBones header rows={3} />
        </Skeleton>
      </View>
    );
  }

  if (isComplete && summary) {
    return (
      <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.completePadding}>
        {/* A rare moment, so it gets the one confirming pulse */}
        <PulseConfirm color={colors.success} radius={44} style={styles.completeIconWrap}>
          <View style={[styles.completeIcon, { backgroundColor: colors.success + '20' }]}>
            <Ionicons name="checkmark" size={48} color={colors.success} />
          </View>
        </PulseConfirm>
        <Text style={[styles.completeTitle, { color: colors.text }]}>Workout Logged</Text>
        <Text style={[styles.completeTime, { color: colors.text }]}>{formatTime(summary.seconds)}</Text>
        <Text style={[styles.completeStats, { color: colors.textSecondary }]}>
          {summary.exercises} {summary.exercises === 1 ? 'exercise' : 'exercises'} · {summary.sets} {summary.sets === 1 ? 'set' : 'sets'}
        </Text>
        {summary.sessionId && <FinishTrend id={summary.sessionId} unit={weightUnit}/>}
        <SummaryHighlights
          records={summary.records}
          comparison={summary.comparison}
          unit={weightUnit}
          unitFor={id => summary.units.get(id) ?? weightUnit}
        />
        {summary.next && (
          <View style={styles.nextBlock}>
            <Text style={[styles.nextText, { color: colors.text }]}>{summary.next.next}</Text>
            {summary.next.rest && (
              <Text style={[styles.restText, { color: colors.textSecondary }]}>{summary.next.rest}</Text>
            )}
          </View>
        )}
        <Button title="Done" onPress={() => router.back()} variant="primary" size="lg" style={styles.doneButton} />
      </ScrollView>
    );
  }

  if (!activeWorkout) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textSecondary }}>No active workout</Text>
        <Button title="Go Back" onPress={() => router.back()} variant="secondary" style={{ marginTop: Spacing.lg }} />
      </View>
    );
  }

  // One tip at a time, on a card it applies to, preferring the exercise you're on. Not before
  // settings load (or if they failed), or every tip would flash on each workout
  const hint = settingsLoading || settingsError ? null : pickHint(settings.hintsSeen, activeWorkout.exercises, isSettled);

  const resting = restSeconds !== null && restSeconds > 0;
  const shownAnchor = resting ? resolveRestAnchor(activeWorkout.exercises, restAnchor) : null;
  const skipRest = () => {
    dismissRestTimer();
    setRestAnchor(null);
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.headerWrap, { borderBottomColor: colors.separator }]}>
        <View style={styles.header}>
          <RNView style={styles.headerTools}>
            <Pressable onPress={handleClose} style={styles.headerIcon} accessibilityRole="button" accessibilityLabel="Leave workout">
              <Ionicons name="close" size={25} color={colors.tint} />
            </Pressable>
            {activeWorkout.exercises.length > 1 && (
              <Pressable accessibilityRole="button" accessibilityLabel="Reorder exercises" style={styles.headerIcon}
                onPress={() => { Keyboard.dismiss(); setOrdering(true); }}>
                <Ionicons name="reorder-three" size={28} color={colors.tint} />
              </Pressable>
            )}
          </RNView>
          <View style={styles.headerCenter} accessible accessibilityLabel={`${activeWorkout.templateName}, ${formatTime(elapsedSeconds)} elapsed`}>
            <Text style={[styles.headerTitle, { color: colors.text }]} numberOfLines={1}>{activeWorkout.templateName}</Text>
            <Text style={[styles.headerTimer, { color: colors.textSecondary }]}>{formatTime(elapsedSeconds)}</Text>
          </View>
          {/* Finish is always in reach, not only at the bottom of a long list (same confirm) */}
          {activeWorkout.exercises.length > 0 ? (
            <Pressable
              onPress={handleFinish}
              style={({ pressed }) => [styles.headerSide, styles.headerSideRight, pressed && { opacity: 0.5 }]}
              accessibilityRole="button"
              accessibilityLabel="Finish workout"
            >
              <Text style={[styles.headerAction, styles.headerFinish, { color: colors.tint }]} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.4}>
                Finish
              </Text>
            </Pressable>
          ) : (
            <View style={styles.headerSide} />
          )}
        </View>
        <WorkoutProgress {...workingSetProgress(activeWorkout.exercises)}
          minutes={remainingMinutes(activeWorkout.exercises, defaultRestSeconds, restSeconds)} />
      </View>

      <KeyboardAvoidingView behavior="padding" style={styles.flex} keyboardVerticalOffset={100}>
        {ordering && <ExerciseOrder cards={activeWorkout.exercises} close={() => setOrdering(false)}
          save={ids => { reorderExercises(ids); setOrdering(false); setFollow(null); }} />}
        <ScrollView
          ref={scroll}
          onScroll={event => { scrollY.current = event.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
          style={styles.flex}
          // Room for the toast while it's up, so it never covers Finish Workout (or a tap meant for it)
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.xxl + (toast ? TOAST_SPACE : 0) }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {activeWorkout.exercises.length === 0 && (
            <Text style={[styles.emptyHint, { color: colors.textSecondary }]}>
              Add your first exercise to start logging.
            </Text>
          )}

          {activeWorkout.exercises.map(exercise => (
            <ExerciseCard
              key={exercise.id}
              nextId={next?.cardId === exercise.id ? next.setId : undefined}
              nextRef={nextRow}
              exercise={exercise}
              weightUnit={exercise.settings.weightUnitOverride ?? weightUnit}
              previousSets={previousSets.get(exercise.exerciseId)}
              onWarmups={getPreferences().showWarmups ? targets => applyWarmups(exercise.id, targets) : undefined}
              onAddSet={() => {
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                contextAddSet(exercise.id);
              }}
              onRemoveSet={setNumber => {
                // Only a swipe shows the swipe tip was learned
                void markHintSeen('swipe-delete');
                void handleRemoveSet(exercise.id, setNumber);
              }}
              onCompleteSet={(setNumber, reps, weight) => void handleCompleteSet(exercise, setNumber, reps, weight)}
              editingSetId={editingSetId}
              onEditSet={id => {
                if (id) void markHintSeen('edit-set');
                setEditingSetId(id);
              }}
              onUpdateSet={(setNumber, reps, weight) => void handleUpdateSet(exercise, setNumber, reps, weight)}
              suggestion={suggestionFor(exercise)}
              onSetEffort={(setNumber, rir) => void handleSetEffort(exercise, setNumber, rir)}
              onToggleWarmup={(setNumber, isWarmup) => {
                void markHintSeen('warmup');
                void handleToggleWarmup(exercise, setNumber, isWarmup);
              }}
              hint={
                hint && hint.exerciseInstanceId === exercise.id
                  ? { text: HINT_TEXT[hint.id], onDismiss: () => void markHintSeen(hint.id) }
                  : undefined
              }
              onOpenMenu={() => {
                pendingReplaceRef.current = null;
                setActiveExerciseMenu(exercise.id);
              }}
              rest={
                shownAnchor && shownAnchor.exerciseInstanceId === exercise.id && restSeconds !== null
                  ? { afterSetNumber: shownAnchor.setNumber, seconds: restSeconds, onAdjust: adjustRestTimer, onSkip: skipRest }
                  : undefined
              }
            />
          ))}

          <Button
            title="Add Exercise"
            variant="secondary"
            icon={<Ionicons name="add" size={20} color={colors.primary} />}
            onPress={() => {
              setReplaceTarget(null);
              setShowExercisePicker(true);
            }}
            fullWidth
          />

          {activeWorkout.exercises.length > 0 && (
            <Button title="Finish Workout" variant="primary" onPress={handleFinish} fullWidth style={styles.finishButton} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <Toast toast={toast} onHide={hideToast} bottom={insets.bottom + Spacing.md} />

      {celebration ? (
        <PRCelebration
          key={celebration.id}
          visible
          kind={celebration.kind}
          exerciseName={celebration.exerciseName}
          value={celebration.value}
          previousBest={celebration.previous}
          unit={celebration.unit}
          onDismiss={() => setCelebration(c => (c?.id === celebration.id ? null : c))}
        />
      ) : null}

      <ExercisePickerModal
        visible={showExercisePicker}
        onClose={() => setShowExercisePicker(false)}
        onSelect={exercise => (replaceTarget ? void handleReplaceExercise(exercise) : handleAddExercise(exercise))}
        title={replaceTarget ? `Replace ${replaceTarget.name}` : 'Add Exercise'}
        similarTo={replaceTarget?.exerciseId ?? null}
        occupied={activeWorkout?.exercises.map(ex => ex.exerciseId)}
        swapControls={slot && (
          <SegmentedControl<'today' | 'plan'>
            style={{ marginHorizontal: 16, marginVertical: 6 }}
            options={[{ label: 'Today only', value: 'today' }, { label: 'Today + plan', value: 'plan' }]}
            selectedValue={swapScope}
            onValueChange={setSwapScope}
          />
        )}
      />

      {/* Exercise options sheet */}
      <Modal
        visible={activeExerciseMenu !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setActiveExerciseMenu(null)}
        onDismiss={handleMenuDismissed}
      >
        {/* Neither wrapper is a VoiceOver element: an accessible Pressable would swallow the whole
            sheet into one element. VoiceOver closes it with Done or the two-finger scrub */}
        <Pressable style={[styles.sheetOverlay, { backgroundColor: colors.scrim }]} onPress={() => setActiveExerciseMenu(null)} accessible={false}>
          <Pressable
            style={[styles.sheet, { backgroundColor: colors.cardElevated, paddingBottom: insets.bottom + Spacing.lg }]}
            onPress={(e) => e.stopPropagation()}
            accessible={false}
            accessibilityViewIsModal
            onAccessibilityEscape={() => setActiveExerciseMenu(null)}
          >
            <RNView style={[styles.sheetHandle, { backgroundColor: colors.separatorOpaque }]} />
            <ScrollView>
              <Text style={[styles.sheetTitle, { color: colors.text }]} accessibilityRole="header">{menuExercise?.name}</Text>

              {menuExercise && <GearSelector exercise={menuExercise} unit={menuExercise.settings.weightUnitOverride ?? weightUnit} />}
              <Text style={[styles.settingLabel, { color: colors.textSecondary }]}>Rest Timer</Text>
              <SegmentedControl
                options={[...new Set([...REST_OPTIONS, defaultRestSeconds])].sort((a, b) => a - b)
                  .map(s => ({ label: `${s}s`, value: String(s) }))}
                selectedValue={String(menuExercise?.settings.restSecondsOverride ?? defaultRestSeconds)}
                onValueChange={(value) => {
                  if (!activeExerciseMenu || !menuExercise) return;
                  const restSeconds = parseInt(value, 10);
                  // Picking the default clears the override, so the exercise follows the Settings value again
                  const override = restSeconds === defaultRestSeconds ? null : restSeconds;
                  contextUpdateExerciseSettings(activeExerciseMenu, { restSecondsOverride: override });
                  remember(menuExercise.exerciseId, { restSeconds: override });
                }}
              />

              <Text style={[styles.settingLabel, { color: colors.textSecondary }]}>Weight Unit</Text>
              <SegmentedControl
                options={[{ label: 'kg', value: 'kg' }, { label: 'lbs', value: 'lbs' }]}
                selectedValue={menuExercise?.settings.weightUnitOverride ?? weightUnit}
                onValueChange={(value) => {
                  if (!activeExerciseMenu || !menuExercise) return;
                  const unit = value === weightUnit ? null : (value as WeightUnit);
                  contextUpdateExerciseSettings(activeExerciseMenu, { weightUnitOverride: unit });
                  remember(menuExercise.exerciseId, { weightUnit: unit });
                }}
              />
              <Text style={[styles.settingNote, { color: colors.textSecondary }]}>
                Kept for this exercise in future workouts.
              </Text>

              {menuHasLogged ? (
                <Text style={[styles.settingNote, { color: colors.textSecondary, marginTop: Spacing.lg }]}>
                  Replace is available before the first set is logged.
                </Text>
              ) : (
                <Button
                  title="Replace Exercise"
                  onPress={() => activeExerciseMenu && handleStartReplace(activeExerciseMenu)}
                  variant="ghost"
                  style={{ marginTop: Spacing.lg }}
                />
              )}
              {menuExercise && menuExercise.sets.length > 1 && menuLast && !menuLast.completed && (
                <Button
                  title="Remove Last Set"
                  variant="ghost"
                  onPress={() => {
                    setActiveExerciseMenu(null);
                    void handleRemoveSet(menuExercise.id, menuLast.setNumber);
                  }}
                />
              )}
              <Button
                title="Remove Exercise"
                onPress={() => activeExerciseMenu && handleRemoveExercise(activeExerciseMenu)}
                variant="ghost"
                textStyle={{ color: colors.error }}
                style={{ marginTop: Spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.separator }}
              />
            </ScrollView>
            {/* Kept well apart from Remove Exercise, the destructive action above it */}
            <Button title="Done" onPress={() => setActiveExerciseMenu(null)} variant="primary" style={{ marginTop: Spacing.lg }} />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  skeleton: { paddingHorizontal: Spacing.lg },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerWrap: {
    paddingBottom: Spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.sm,
    paddingTop: Spacing.md,
  },
  headerTools: { width: 88, flexDirection: 'row' },
  headerIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerSide: {
    width: 88,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.sm,
  },
  headerAction: { ...Typography.body },
  headerSideRight: { alignItems: 'flex-end' },
  headerFinish: { fontWeight: '600' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { ...Typography.headline },
  headerTimer: { ...TextStyles.clock, marginTop: Spacing.xxs },
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    gap: Spacing.md,
  },
  emptyHint: {
    ...Typography.subhead,
    textAlign: 'center',
    marginVertical: Spacing.xl,
  },
  finishButton: { marginTop: Spacing.sm },
  completePadding: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  completeIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completeIconWrap: { marginBottom: Spacing.xl },
  completeTitle: { ...Typography.title1 },
  completeTime: { ...TextStyles.numericLarge, fontFamily: TextStyles.clock.fontFamily, fontWeight: '400', marginTop: Spacing.sm },
  completeStats: { ...Typography.subhead, marginTop: Spacing.xs },
  nextBlock: { marginTop: Spacing.xl, alignItems: 'center', gap: Spacing.xxs },
  nextText: { ...Typography.body, textAlign: 'center' },
  restText: { ...Typography.subhead, textAlign: 'center' },
  doneButton: { marginTop: Spacing.xxl, minWidth: 200 },
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '90%',
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
  },
  sheetHandle: {
    width: 36,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: Spacing.md,
  },
  sheetTitle: {
    ...Typography.headline,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  settingLabel: {
    ...Typography.footnote,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  settingNote: {
    ...Typography.footnote,
    marginTop: Spacing.sm,
  },
});
