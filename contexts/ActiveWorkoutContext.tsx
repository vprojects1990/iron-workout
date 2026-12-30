import { withWarmups, type WarmTarget } from '@/utils/warmups';
import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { AppState } from 'react-native';
import { db } from '@/db';
import { workoutSessions, setLogs, type SetLog } from '@/db/schema';
import { eq, isNull } from 'drizzle-orm';
import { fetchExercisesByIds, fetchTemplateExercisesWithDetails, fetchLastSessionSets } from '@/db/queries';
import { mergeRestoredExercises, type LoggedSet } from './restoreExercises';
import { parseSessionState, restoreFromState, snapshotSession } from './sessionState';
import { planSetRemoval, renumberBack, checkRestore, type RemovedSet } from './setRemoval';
import { planSetUpdate } from './setUpdate';
import { applySetRemoval, applySetRestore, applySetUpdate, applySessionState, applyExerciseRemoval, applyExerciseSwaps, replacePlannedLift, applySetMeta } from '@/db/sessionEdits';
import { planExerciseReplace, originalLift, applySwap, dropSwapsTo, parseSwaps, applySwapsToTemplate, type ExerciseSwaps, type ReplacePlan } from './exerciseReplace';
import { loadExercisePreferencesSafe, toExerciseSettings } from '@/db/exercisePreferences';
import { scheduleRestEnd, cancelRestEnd } from '@/utils/restNotification';
import { syncRestActivity, onAppActive, type RestActivityInfo } from '@/utils/restActivity';
import { useAppState } from '@/hooks/useAppState';
import type { ActiveSetData, ExerciseSettings, WorkoutExercise } from '@/types';
import { logError } from '@/utils/errorLog';

// Re-export types for backward compatibility
export type { ActiveSetData, ExerciseSettings, WorkoutExercise } from '@/types';
export type { SetData } from '@/types';

// ActiveWorkoutContext uses ActiveSetData internally (aliased as SetData for local use)
type SetData = ActiveSetData;

export type { RemovedSet } from './setRemoval';

export type ActiveWorkoutState = {
  sessionId: string;
  templateId: string | null;
  templateName: string;
  startedAt: Date;
  exercises: WorkoutExercise[];
  restEndTime: number | null;
  /** Template exercises replaced in this workout (saved, so a restart keeps them). */
  exerciseSwaps: ExerciseSwaps;
};

type ActiveWorkoutContextType = {
  // State
  activeWorkout: ActiveWorkoutState | null;
  isLoading: boolean;
  hasActiveWorkout: boolean;

  // Computed values
  elapsedSeconds: number;
  restSeconds: number | null;

  // Actions
  startWorkout: (
    templateId: string | null,
    templateName: string,
    exercises: WorkoutExercise[]
  ) => Promise<void>;
  completeSet: (
    exerciseInstanceId: string,
    setNumber: number,
    reps: number,
    weight: number,
    /** The rest that starts after this set, saved with it. */
    restSeconds?: number | null
  ) => Promise<void>;
  applyWarmups: (id: string, targets: WarmTarget[]) => void;
  addSet: (exerciseInstanceId: string) => void;
  /**
   * Remove a set (logged sets are deleted from the database too). Rejects if that fails, after
   * undoing. Resolves with what Undo needs, or null when nothing changed or it can't be undone.
   */
  removeSet: (exerciseInstanceId: string, setNumber: number) => Promise<RemovedSet | null>;
  /**
   * Undo a removeSet. Resolves 'changed' or 'ended' (changing nothing) when that card has changed
   * since or the workout is over. Rejects if saving fails, after putting the screen back.
   */
  restoreSet: (removed: RemovedSet) => Promise<'restored' | 'changed' | 'ended'>;
  /** Rate a logged set's effort (reps in reserve, null clears). Rejects if saving fails, after undoing. */
  setEffort: (exerciseInstanceId: string, setNumber: number, rir: number | null) => Promise<void>;
  /** Mark a set as a warm-up or a working set (logged sets are saved). Rejects if saving fails, after undoing. */
  setWarmup: (exerciseInstanceId: string, setNumber: number, isWarmup: boolean) => Promise<void>;
  /** Correct a logged set's reps and weight (kg). Rejects if saving fails, after undoing. */
  updateSet: (exerciseInstanceId: string, setNumber: number, reps: number, weight: number | null) => Promise<void>;
  addExercise: (exercise: { exerciseId: string; name: string; equipment: string }) => void;
  /**
   * Remove a card and delete its logged sets. 'saving' (changing nothing) while one of its sets
   * is still being saved. Throws if deleting the sets fails, changing nothing.
   */
  reorderExercises: (ids: string[]) => void;
  removeExercise: (exerciseInstanceId: string) => 'ok' | 'saving';
  /**
   * Swap an exercise with no logged sets for another, in the same slot, optionally updating the plan.
   * Returns why it didn't happen, or 'ok'. Rejects (after undoing) if saving fails.
   */
  replaceExercise: (
    exerciseInstanceId: string,
    exercise: { exerciseId: string; name: string; equipment: string },
    slotId?: string
  ) => Promise<'ok' | Exclude<ReplacePlan, { ok: true }>['reason']>;
  updateExerciseSettings: (exerciseInstanceId: string, settings: Partial<ExerciseSettings>) => void;
  completeWorkout: () => Promise<void>;
  abandonWorkout: () => Promise<void>;
  dismissRestTimer: () => void;
  /**
   * `info` builds the Lock Screen text about the next set from the current exercises (see
   * utils/restActivityInfo.ts). It gets the latest state, not the one from when the set was tapped.
   */
  startRestTimer: (seconds: number, info?: (exercises: WorkoutExercise[]) => RestActivityInfo) => void;
  /** Add (or with a negative value, remove) seconds from the running rest timer. */
  adjustRestTimer: (deltaSeconds: number) => void;
};

// ============================================================================
// Context
// ============================================================================

const ActiveWorkoutContext = createContext<ActiveWorkoutContextType | undefined>(undefined);

// ============================================================================
// Provider
// ============================================================================

export function ActiveWorkoutProvider({ children }: { children: React.ReactNode }) {
  const [activeWorkout, setActiveWorkout] = useState<ActiveWorkoutState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [restSeconds, setRestSeconds] = useState<number | null>(null);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const restTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // When the current rest began and what the Lock Screen says about it (saved with the workout's
  // shape, so a rest still running after a restart keeps its Lock Screen countdown)
  const [restMeta, setRestMeta] = useState<{ startedAtMs: number; info: RestActivityInfo } | null>(null);
  // Rebuilds the Lock Screen text when the exercises change mid-rest (Replace Exercise)
  const restInfoBuilderRef = useRef<((exercises: WorkoutExercise[]) => RestActivityInfo) | null>(null);

  // Ref to avoid stale closures in callbacks
  const activeWorkoutRef = useRef<ActiveWorkoutState | null>(null);
  activeWorkoutRef.current = activeWorkout;

  // Handle app returning from background - recalculate timers
  const handleForeground = useCallback(() => {
    void onAppActive();
    if (activeWorkout) {
      setElapsedSeconds(elapsedSince(activeWorkout.startedAt));

      if (activeWorkout.restEndTime !== null) {
        const remainingMs = activeWorkout.restEndTime - Date.now();
        if (remainingMs <= 0) {
          setRestSeconds(0);
          setActiveWorkout(prev => prev ? { ...prev, restEndTime: null } : null);
        } else {
          setRestSeconds(Math.ceil(remainingMs / 1000));
        }
      }
    }
  }, [activeWorkout]);

  useAppState(handleForeground);

  // -------------------------------------------------------------------------
  // Initialize: Check for existing active workout on mount
  // -------------------------------------------------------------------------
  useEffect(() => {
    async function checkForActiveWorkout() {
      try {
        const incompleteSession = await db
          .select()
          .from(workoutSessions)
          .where(isNull(workoutSessions.completedAt))
          .limit(1);

        if (incompleteSession.length > 0) {
          const session = incompleteSession[0];

          const completedSets = await db
            .select()
            .from(setLogs)
            .where(eq(setLogs.sessionId, session.id));

          const exerciseSwaps = parseSwaps(session.exerciseSwaps);
          // The saved shape brings back exactly what was on screen; without one (a workout
          // started before v1.32, or a bad save) rebuild from the template as before
          const saved = parseSessionState(session.sessionState);
          let restored: ReturnType<typeof restoreSaved> = null;
          try {
            restored = saved ? restoreSaved(saved, completedSets) : null;
          } catch (error) {
            logError('restore-session-state', error);
          }
          if (saved && !restored) logError('restore-session-state', new Error('saved shape unusable, rebuilt from the template'));
          const exerciseState = restored?.exercises ?? rebuildExerciseState(completedSets, session.templateId, session.id, exerciseSwaps);
          const rest = restored?.rest ?? null;
          if (rest?.startedAtMs != null && rest.info) setRestMeta({ startedAtMs: rest.startedAtMs, info: rest.info });

          setActiveWorkout({
            sessionId: session.id,
            templateId: session.templateId,
            templateName: session.templateName,
            startedAt: session.startedAt,
            exercises: exerciseState,
            restEndTime: rest?.endsAtMs ?? null,
            exerciseSwaps,
          });
        }
      } catch (error) {
        logError('restore-active-workout', error);
      } finally {
        setIsLoading(false);
      }
    }

    void checkForActiveWorkout();
  }, []);

  // -------------------------------------------------------------------------
  // Save the workout's shape whenever it changes (cards, rows, warm-ups, a running rest), so a
  // restart brings back exactly this. Logged values live in set_logs; this is the layout.
  // -------------------------------------------------------------------------
  const lastSavedStateRef = useRef<string | null>(null);
  const sessionIdForSave = activeWorkout?.sessionId ?? null;
  const exercisesForSave = activeWorkout?.exercises;
  const restEndForSave = activeWorkout?.restEndTime ?? null;
  useEffect(() => {
    if (!sessionIdForSave || !exercisesForSave) {
      lastSavedStateRef.current = null;
      return;
    }
    const rest = restEndForSave !== null
      ? { endsAtMs: restEndForSave, startedAtMs: restMeta?.startedAtMs ?? null, info: restMeta?.info ?? null }
      : null;
    const json = JSON.stringify(snapshotSession(exercisesForSave, rest));
    const key = `${sessionIdForSave}:${json}`;
    if (key === lastSavedStateRef.current) return;
    try {
      applySessionState(sessionIdForSave, json);
      lastSavedStateRef.current = key;
    } catch (error) {
      logError('save-session-state', error);
    }
  }, [sessionIdForSave, exercisesForSave, restEndForSave, restMeta]);

  // -------------------------------------------------------------------------
  // Elapsed time timer
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!activeWorkout) {
      if (timerRef.current) clearInterval(timerRef.current);
      setElapsedSeconds(0);
      return;
    }

    setElapsedSeconds(elapsedSince(activeWorkout.startedAt));

    timerRef.current = setInterval(() => {
      setElapsedSeconds(elapsedSince(activeWorkout.startedAt));
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [activeWorkout?.sessionId]);

  // -------------------------------------------------------------------------
  // Rest timer
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!activeWorkout?.restEndTime) {
      setRestSeconds(null);
      if (restTimerRef.current) clearInterval(restTimerRef.current);
      return;
    }

    const updateRestTimer = () => {
      const remaining = Math.max(0, Math.ceil((activeWorkout.restEndTime! - Date.now()) / 1000));
      setRestSeconds(remaining);
      if (remaining === 0) {
        setActiveWorkout(prev => (prev ? { ...prev, restEndTime: null } : null));
      }
    };

    updateRestTimer();
    restTimerRef.current = setInterval(updateRestTimer, 1000);

    return () => {
      if (restTimerRef.current) clearInterval(restTimerRef.current);
    };
  }, [activeWorkout?.restEndTime]);

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  const startWorkout = useCallback(
    async (
      templateId: string | null,
      templateName: string,
      exerciseList: WorkoutExercise[]
    ) => {
      const sessionId = `session-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const startedAt = new Date();

      try {
        await db.insert(workoutSessions).values({
          id: sessionId,
          templateId,
          templateName,
          startedAt,
          completedAt: null,
          durationSeconds: null,
        });

        setActiveWorkout({
          sessionId,
          templateId,
          templateName,
          startedAt,
          exercises: exerciseList,
          restEndTime: null,
          exerciseSwaps: {},
        });
      } catch (error) {
        throw error;
      }
    },
    []
  );

  const completeSet = useCallback(
    async (exerciseInstanceId: string, setNumber: number, reps: number, weight: number, restSeconds: number | null = null) => {
      // Use ref to avoid stale closure
      const workout = activeWorkoutRef.current;
      if (!workout) return;

      const exercise = workout.exercises.find(e => e.id === exerciseInstanceId);
      if (!exercise) return;

      // The card keys rows by id: a failed save must restore this one so typed values survive
      const pendingId = exercise.sets.find(s => s.setNumber === setNumber)?.id;

      // Generate unique ID with random suffix to avoid collisions
      const setId = `set-${Date.now()}-${setNumber}-${Math.random().toString(36).substring(2, 9)}`;

      // Optimistic update (the ref too, so a warm-up or effort change before the next render
      // sees the set as saving, not open)
      const logged = (w: ActiveWorkoutState): ActiveWorkoutState => ({
        ...w,
        exercises: w.exercises.map(ex =>
          ex.id === exerciseInstanceId
            ? {
                ...ex,
                sets: ex.sets.map(s =>
                  s.setNumber === setNumber ? { ...s, id: setId, reps, weight, completed: true, dbSynced: false } : s
                ),
              }
            : ex
        ),
      });
      if (activeWorkoutRef.current) activeWorkoutRef.current = logged(activeWorkoutRef.current);
      setActiveWorkout(prev => (prev ? logged(prev) : null));

      try {
        await db.insert(setLogs).values({
          id: setId,
          sessionId: workout.sessionId,
          exerciseId: exercise.exerciseId,
          setNumber,
          reps,
          weight,
          restSeconds,
          isWarmup: exercise.sets.find(s => s.setNumber === setNumber)?.isWarmup ?? false,
        });

        // Mark as synced
        setActiveWorkout(prev => {
          if (!prev) return null;
          return {
            ...prev,
            exercises: prev.exercises.map(ex =>
              ex.id === exerciseInstanceId
                ? {
                    ...ex,
                    sets: ex.sets.map(s => (s.id === setId ? { ...s, dbSynced: true } : s)),
                  }
                : ex
            ),
          };
        });
      } catch (error) {
        logError('save-set-db', error);
        // Rollback optimistic update on failure
        setActiveWorkout(prev => {
          if (!prev) return null;
          return {
            ...prev,
            exercises: prev.exercises.map(ex =>
              ex.id === exerciseInstanceId
                ? {
                    ...ex,
                    sets: ex.sets.map(s =>
                      s.id === setId
                        ? { ...s, id: pendingId ?? s.id, reps: null, weight: null, completed: false, dbSynced: false }
                        : s
                    ),
                  }
                : ex
            ),
          };
        });
        throw error;
      }
    },
    [] // Stable callback - uses ref
  );

  const applyWarmups = useCallback((id: string, targets: WarmTarget[]) => {
    const stamp = Date.now().toString();
    setActiveWorkout(prev => prev && ({
      ...prev, exercises: prev.exercises.map(ex => ex.id === id
        ? { ...ex, sets: withWarmups(ex.sets, targets, stamp) } : ex),
    }));
  }, []);

  const addSet = useCallback((exerciseInstanceId: string) => {
    setActiveWorkout(prev => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.map(ex => {
          if (ex.id !== exerciseInstanceId) return ex;
          const nextSetNumber = ex.sets.length + 1;
          return {
            ...ex,
            sets: [
              ...ex.sets,
              {
                // Unique per set: the card keys rows by id, so typed values stay with their set
                id: `pending-${Date.now()}-${nextSetNumber}-${Math.random().toString(36).substring(2, 7)}`,
                setNumber: nextSetNumber,
                reps: null,
                weight: null,
                completed: false,
                dbSynced: false,
              },
            ],
          };
        }),
      };
    });
  }, []);

  const removeSet = useCallback(async (exerciseInstanceId: string, setNumber: number) => {
    // Use ref to avoid stale closure
    const workout = activeWorkoutRef.current;
    const exercise = workout?.exercises.find(e => e.id === exerciseInstanceId);
    if (!workout || !exercise) return null;
    const plan = planSetRemoval(exercise.sets, setNumber);
    if (!plan) return null;

    const previousSets = exercise.sets;
    // Swap this card's sets only if they're still the ones we planned from
    const replaceSets = (from: SetData[], to: SetData[]) => {
      const swap = (w: ActiveWorkoutState): ActiveWorkoutState => ({
        ...w,
        exercises: w.exercises.map(ex => (ex.id === exerciseInstanceId && ex.sets === from ? { ...ex, sets: to } : ex)),
      });
      // Update the ref now, not on the next render: a second quick delete must plan from this state
      if (activeWorkoutRef.current) activeWorkoutRef.current = swap(activeWorkoutRef.current);
      setActiveWorkout(prev => (prev ? swap(prev) : null));
    };

    // Optimistic update
    replaceSets(previousSets, plan.sets);
    const removed: RemovedSet = {
      sessionId: workout.sessionId,
      exerciseInstanceId,
      before: previousSets,
      after: plan.sets,
      row: null,
      renumberBack: renumberBack(previousSets, plan.renumber),
    };
    if (!plan.deleteId && plan.renumber.length === 0) return removed;

    let row: SetLog | null;
    try {
      row = applySetRemoval(workout.sessionId, plan.deleteId, plan.renumber);
    } catch (error) {
      logError('remove-set-db', error);
      // Rollback: the transaction undid everything, so put the sets back
      replaceSets(plan.sets, previousSets);
      throw error;
    }
    // A logged set with no saved row means the database had already lost it: nothing to put back
    if (plan.deleteId && !row) {
      logError('remove-set-missing-row', new Error('logged set had no saved row'));
      return null;
    }
    return { ...removed, row };
  }, []);

  const restoreSet = useCallback(async (removed: RemovedSet) => {
    const check = checkRestore(activeWorkoutRef.current, removed);
    if (check !== 'ok') return check;

    const swap = (from: SetData[], to: SetData[]) => {
      const apply = (w: ActiveWorkoutState): ActiveWorkoutState => ({
        ...w,
        exercises: w.exercises.map(ex => (ex.id === removed.exerciseInstanceId && ex.sets === from ? { ...ex, sets: to } : ex)),
      });
      if (activeWorkoutRef.current) activeWorkoutRef.current = apply(activeWorkoutRef.current);
      setActiveWorkout(prev => (prev ? apply(prev) : null));
    };

    swap(removed.after, removed.before);
    if (!removed.row && removed.renumberBack.length === 0) return 'restored';
    try {
      applySetRestore(removed.sessionId, removed.row, removed.renumberBack);
    } catch (error) {
      logError('restore-set-db', error);
      swap(removed.before, removed.after);
      throw error;
    }
    return 'restored';
  }, []);

  const updateSet = useCallback(async (exerciseInstanceId: string, setNumber: number, reps: number, weight: number | null) => {
    const workout = activeWorkoutRef.current;
    const exercise = workout?.exercises.find(e => e.id === exerciseInstanceId);
    if (!workout || !exercise) return;
    const plan = planSetUpdate(exercise.sets, setNumber, reps, weight);
    if (!plan) return;

    // Patch the one row by id (not by swapping the card's sets array): an update still queued
    // from logging another set must not make this one silently miss the screen
    const patch = (values: { reps: number | null; weight: number | null }) => {
      const apply = (w: ActiveWorkoutState): ActiveWorkoutState => ({
        ...w,
        exercises: w.exercises.map(ex =>
          ex.id === exerciseInstanceId ? { ...ex, sets: ex.sets.map(s => (s.id === plan.id ? { ...s, ...values } : s)) } : ex
        ),
      });
      if (activeWorkoutRef.current) activeWorkoutRef.current = apply(activeWorkoutRef.current);
      setActiveWorkout(prev => (prev ? apply(prev) : null));
    };

    patch({ reps: plan.reps, weight: plan.weight });
    try {
      applySetUpdate(workout.sessionId, plan.id, plan.weight, plan.reps);
    } catch (error) {
      logError('update-set-db', error);
      patch(plan.previous);
      throw error;
    }
  }, []);

  /**
   * Change a set's effort rating or warm-up flag. An open set changes on screen only (it's saved
   * when logged); a logged set is saved, and undone on screen if that fails. A set still being
   * saved can't change yet (its insert already has its values).
   */
  const setSetMeta = useCallback(
    async (exerciseInstanceId: string, setNumber: number, meta: { rir?: number | null; isWarmup?: boolean }) => {
      const workout = activeWorkoutRef.current;
      const set = workout?.exercises.find(e => e.id === exerciseInstanceId)?.sets.find(s => s.setNumber === setNumber);
      if (!workout || !set) return;
      if (set.completed && !set.dbSynced) return;
      const previous = { rir: set.rir ?? null, isWarmup: set.isWarmup ?? false };
      const patch = (values: { rir?: number | null; isWarmup?: boolean }) => {
        const apply = (w: ActiveWorkoutState): ActiveWorkoutState => ({
          ...w,
          exercises: w.exercises.map(ex =>
            ex.id === exerciseInstanceId ? { ...ex, sets: ex.sets.map(s => (s.id === set.id ? { ...s, ...values } : s)) } : ex
          ),
        });
        if (activeWorkoutRef.current) activeWorkoutRef.current = apply(activeWorkoutRef.current);
        setActiveWorkout(prev => (prev ? apply(prev) : null));
      };
      // A warm-up isn't rated
      const values = meta.isWarmup ? { ...meta, rir: null } : meta;
      patch(values);
      if (!set.completed) return;
      try {
        applySetMeta(workout.sessionId, set.id, values);
      } catch (error) {
        logError('set-meta-db', error);
        patch(previous);
        throw error;
      }
    },
    []
  );
  const setEffort = useCallback(
    (exerciseInstanceId: string, setNumber: number, rir: number | null) => setSetMeta(exerciseInstanceId, setNumber, { rir }),
    [setSetMeta]
  );
  const setWarmup = useCallback(
    (exerciseInstanceId: string, setNumber: number, isWarmup: boolean) => setSetMeta(exerciseInstanceId, setNumber, { isWarmup }),
    [setSetMeta]
  );

  const addExercise = useCallback(
    (exercise: { exerciseId: string; name: string; equipment: string }) => {
      // Read outside the state updater (updaters must stay pure)
      const settings = readSettings(exercise.exerciseId);
      setActiveWorkout(prev => {
        if (!prev) return null;
        const newExercise: WorkoutExercise = {
          ...exercise,
          id: `${exercise.exerciseId}-${Date.now()}`,
          sets: [
            {
              id: `pending-${Date.now()}`,
              setNumber: 1,
              reps: null,
              weight: null,
              completed: false,
              dbSynced: false,
            },
          ],
          settings,
        };
        return {
          ...prev,
          exercises: [...prev.exercises, newExercise],
        };
      });
    },
    []
  );

  const reorderExercises = useCallback((ids: string[]) => {
    const workout = activeWorkoutRef.current;
    if (!workout || ids.length !== workout.exercises.length || new Set(ids).size !== ids.length) return;
    const byId = new Map(workout.exercises.map(card => [card.id, card]));
    if (!ids.every(id => byId.has(id))) return;
    const exercises = ids.map(id => byId.get(id)!);
    activeWorkoutRef.current = { ...workout, exercises };
    setActiveWorkout(prev => {
      if (!prev || prev.sessionId !== workout.sessionId) return prev;
      const current = new Map(prev.exercises.map(card => [card.id, card]));
      if (current.size !== ids.length || !ids.every(id => current.has(id))) return prev;
      return { ...prev, exercises: ids.map(id => current.get(id)!) };
    });
    const info = restInfoBuilderRef.current?.(exercises);
    if (info) setRestMeta(meta => meta ? { ...meta, info } : null);
  }, []);

  const removeExercise = useCallback((exerciseInstanceId: string) => {
    const workout = activeWorkoutRef.current;
    const removed = workout?.exercises.find(e => e.id === exerciseInstanceId);
    // A set still being saved would land after the delete and bring the card back
    if (removed?.sets.some(s => s.completed && !s.dbSynced)) return 'saving' as const;
    // Its logged sets go too, as the confirm says (else they'd count in History and Insights,
    // and bring the card back after a restart). Throws, changing nothing, if that fails; a
    // failed swaps write below is only logged, as before.
    if (workout && removed) {
      applyExerciseRemoval(workout.sessionId, removed.sets.filter(s => s.completed).map(s => s.id));
    }
    if (workout && removed && Object.values(workout.exerciseSwaps).includes(removed.exerciseId)) {
      const exerciseSwaps = dropSwapsTo(workout.exerciseSwaps, removed.exerciseId);
      try {
        applyExerciseSwaps(workout.sessionId, exerciseSwaps);
        setActiveWorkout(prev => (prev ? { ...prev, exerciseSwaps } : prev));
      } catch (error) {
        logError('remove-exercise-swaps', error);
      }
    }
    setActiveWorkout(prev => {
      if (!prev) return null;
      return {
        ...prev,
        exercises: prev.exercises.filter(ex => ex.id !== exerciseInstanceId),
      };
    });
    return 'ok' as const;
  }, []);

  const replaceExercise = useCallback(
    async (exerciseInstanceId: string, exercise: { exerciseId: string; name: string; equipment: string }, slotId?: string) => {
      const workout = activeWorkoutRef.current;
      if (!workout) return 'not-found' as const;
      const plan = planExerciseReplace(workout.exercises, exerciseInstanceId, exercise, readSettings(exercise.exerciseId));
      if (!plan.ok) return plan.reason;
      const oldCard = workout.exercises.find(e => e.id === exerciseInstanceId)!;
      const newCard = plan.exercises.find(e => e.exerciseId === plan.to)!;
      const previousSwaps = workout.exerciseSwaps;
      const exerciseSwaps = slotId ? dropSwapsTo(previousSwaps, plan.from)
        : applySwap(previousSwaps, plan.from, plan.to);
      // Swap only this card, so updates queued for other cards (a set just saved) aren't lost
      const swapCard = (from: WorkoutExercise, to: WorkoutExercise, swaps: ExerciseSwaps) => {
        setActiveWorkout(prev =>
          prev && prev.sessionId === workout.sessionId
            ? { ...prev, exercises: prev.exercises.map(e => (e.id === from.id ? to : e)), exerciseSwaps: swaps }
            : prev
        );
      };
      activeWorkoutRef.current = { ...workout, exercises: plan.exercises, exerciseSwaps };
      swapCard(oldCard, newCard, exerciseSwaps);
      try {
        if (slotId) {
          if (!workout.templateId) throw new Error('Missing workout template');
          const rest = workout.restEndTime === null ? null : {
            endsAtMs: workout.restEndTime, startedAtMs: restMeta?.startedAtMs ?? null, info: restMeta?.info ?? null,
          };
          replacePlannedLift(workout.sessionId, workout.templateId, slotId,
            originalLift(previousSwaps, plan.from), plan.to, exerciseSwaps,
            JSON.stringify(snapshotSession(plan.exercises, rest)));
        } else {
          applyExerciseSwaps(workout.sessionId, exerciseSwaps);
        }
      } catch (error) {
        logError('replace-exercise-db', error);
        activeWorkoutRef.current = workout;
        swapCard(newCard, oldCard, previousSwaps);
        throw error;
      }
      // A rest in progress may name the replaced exercise as next up on the Lock Screen
      const builder = restInfoBuilderRef.current;
      if (builder) {
        try {
          const info = builder(plan.exercises);
          setRestMeta(m => (m ? { ...m, info } : m));
        } catch (e) {
          logError('rest-activity-info', e);
        }
      }
      return 'ok' as const;
    },
    [restMeta]
  );

  const updateExerciseSettings = useCallback(
    (exerciseInstanceId: string, settings: Partial<ExerciseSettings>) => {
      setActiveWorkout(prev => {
        if (!prev) return null;
        return {
          ...prev,
          exercises: prev.exercises.map(ex =>
            ex.id === exerciseInstanceId
              ? { ...ex, settings: { ...ex.settings, ...settings } }
              : ex
          ),
        };
      });
    },
    []
  );

  // Keep the lock-screen "rest over" alert in step with the timer: scheduled while rest runs,
  // cancelled when it's skipped, ends in the app, or the workout finishes or is abandoned.
  // On launch this clears any stale alert; a rest restored after a restart is scheduled again.
  const restEndTime = activeWorkout?.restEndTime ?? null;
  useEffect(() => {
    if (restEndTime !== null && restEndTime - Date.now() >= 1000) void scheduleRestEnd(restEndTime);
    else void cancelRestEnd();
  }, [restEndTime]);

  // The same for the Lock Screen / Dynamic Island countdown. On launch this ends one left over
  // from before the app was closed.
  useEffect(() => {
    void syncRestActivity(
      restEndTime !== null && restMeta
        ? { startedAtMs: restMeta.startedAtMs, endsAtMs: restEndTime, info: restMeta.info }
        : null,
      // A rest that ends while the app is in the background keeps its "Rest over" view
      { inBackground: AppState.currentState !== 'active' }
    );
  }, [restEndTime, restMeta]);

  const startRestTimer = useCallback((seconds: number, info?: (exercises: WorkoutExercise[]) => RestActivityInfo) => {
    const now = Date.now();
    let built: RestActivityInfo | null = null;
    try {
      built = info ? info(activeWorkoutRef.current?.exercises ?? []) : null;
    } catch (e) {
      logError('rest-activity-info', e);
    }
    restInfoBuilderRef.current = info ?? null;
    setRestMeta(built ? { startedAtMs: now, info: built } : null);
    setActiveWorkout(prev => {
      if (!prev) return null;
      return {
        ...prev,
        restEndTime: now + seconds * 1000,
      };
    });
  }, []);

  const adjustRestTimer = useCallback((deltaSeconds: number) => {
    setActiveWorkout(prev => {
      if (!prev || prev.restEndTime === null) return prev;
      const next = prev.restEndTime + deltaSeconds * 1000;
      // Never push the end time into the past; at least 1s left keeps the sound/haptic cue.
      return { ...prev, restEndTime: Math.max(next, Date.now() + 1000) };
    });
  }, []);

  const dismissRestTimer = useCallback(() => {
    setActiveWorkout(prev => {
      if (!prev) return null;
      return { ...prev, restEndTime: null };
    });
    setRestSeconds(null);
  }, []);

  const completeWorkout = useCallback(async () => {
    const workout = activeWorkoutRef.current;
    if (!workout) return;

    // Compute duration at call time to avoid stale elapsedSeconds
    const durationSeconds = elapsedSince(workout.startedAt);

    try {
      await db
        .update(workoutSessions)
        .set({
          completedAt: new Date(),
          durationSeconds,
          exerciseSwaps: null,
          sessionState: null,
        })
        .where(eq(workoutSessions.id, workout.sessionId));

      setActiveWorkout(null);
    } catch (error) {
      throw error;
    }
  }, []);

  const abandonWorkout = useCallback(async () => {
    const workout = activeWorkoutRef.current;
    if (!workout) return;

    try {
      await db.delete(setLogs).where(eq(setLogs.sessionId, workout.sessionId));
      await db.delete(workoutSessions).where(eq(workoutSessions.id, workout.sessionId));

      setActiveWorkout(null);
    } catch (error) {
      throw error;
    }
  }, []);

  // -------------------------------------------------------------------------
  // Context Value
  // -------------------------------------------------------------------------

  const value: ActiveWorkoutContextType = {
    activeWorkout,
    isLoading,
    hasActiveWorkout: activeWorkout !== null,
    elapsedSeconds,
    restSeconds,
    startWorkout,
    completeSet,
    applyWarmups,
    addSet,
    removeSet,
    restoreSet,
    updateSet,
    setEffort,
    setWarmup,
    addExercise,
    reorderExercises,
    removeExercise,
    replaceExercise,
    updateExerciseSettings,
    completeWorkout,
    abandonWorkout,
    dismissRestTimer,
    startRestTimer,
    adjustRestTimer,
  };

  return <ActiveWorkoutContext.Provider value={value}>{children}</ActiveWorkoutContext.Provider>;
}

// ============================================================================
// Hook
// ============================================================================

export function useActiveWorkoutContext() {
  const context = useContext(ActiveWorkoutContext);
  if (context === undefined) {
    throw new Error('useActiveWorkoutContext must be used within an ActiveWorkoutProvider');
  }
  return context;
}

// ============================================================================
// Helper Functions
// ============================================================================

/** Remembered rest/unit for one exercise; a failed read just means no overrides. */
function readSettings(exerciseId: string): ExerciseSettings {
  const prefs = loadExercisePreferencesSafe([exerciseId], e => logError('load-exercise-preferences', e));
  return toExerciseSettings(prefs.get(exerciseId));
}

/** Restore from the saved shape, looking up names and settings for any card it has to add. */
function restoreSaved(saved: NonNullable<ReturnType<typeof parseSessionState>>, completedSets: LoggedSet[]) {
  const known = new Set(saved.cards.map(c => c.exerciseId));
  const unknownIds = [...new Set(completedSets.map(s => s.exerciseId))].filter(id => !known.has(id));
  const info = new Map(fetchExercisesByIds(unknownIds).map(e => [e.id, { name: e.name, equipment: e.equipment }]));
  const prefs = loadExercisePreferencesSafe(unknownIds, e => logError('load-exercise-preferences', e));
  return restoreFromState(saved, completedSets, Date.now(), id => info.get(id), id => toExerciseSettings(prefs.get(id)));
}

function rebuildExerciseState(
  completedSets: Array<{ exerciseId: string; setNumber: number; reps: number; weight: number; id: string; rir?: number | null; isWarmup?: boolean }>,
  templateId: string | null,
  sessionId: string,
  swaps: ExerciseSwaps
): WorkoutExercise[] {
  const fromTemplate = (templateId ? fetchTemplateExercisesWithDetails(templateId) : [])
    .map(e => ({ exerciseId: e.exerciseId, name: e.name, equipment: e.equipment, targetSets: e.targetSets }));
  // Exercises replaced in this workout go back into their template slots
  const swapTargets = Object.values(swaps);
  const replacements = swapTargets.length > 0
    ? fetchExercisesByIds(swapTargets).map(e => ({ exerciseId: e.id, name: e.name, equipment: e.equipment }))
    : [];
  const templateExercises = applySwapsToTemplate(fromTemplate, swaps, replacements);
  const templateIds = templateExercises.map(e => e.exerciseId);
  const previous = fetchLastSessionSets(templateIds, sessionId);

  const templateIdSet = new Set(templateIds);
  const extraIds = [...new Set(completedSets.map(s => s.exerciseId))].filter(id => !templateIdSet.has(id));
  const extraInfo = fetchExercisesByIds(extraIds).map(e => ({ exerciseId: e.id, name: e.name, equipment: e.equipment }));

  const prefs = loadExercisePreferencesSafe([...templateIds, ...extraIds], e => logError('load-exercise-preferences', e));
  return mergeRestoredExercises(
    templateExercises,
    previous,
    completedSets,
    extraInfo,
    id => toExerciseSettings(prefs.get(id))
  );
}

// A restored session can be ahead of the device clock after a clock change.
function elapsedSince(start: Date) {
  return Math.max(0, Math.floor((Date.now() - start.getTime()) / 1000));
}
