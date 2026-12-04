import { useState, useEffect, useCallback } from 'react';
import { db } from '@/db';
import { setLogs, workoutSessions, templateExercises } from '@/db/schema';
import { eq, desc, isNotNull, and, inArray } from 'drizzle-orm';
import { fetchExercisesByIds } from '@/db/queries';

const SAME_WEIGHT_KG = 0.1;

export type ProgressStatus = 'progressing' | 'maintaining' | 'stalled';

export type SourceWorkout = {
  sessionId: string;
  templateName: string | null;
  date: Date;
  maxWeight: number;
};

export type ExerciseProgress = {
  exerciseId: string;
  exerciseName: string;
  equipment: string;
  primaryMuscle: string;
  targetRepMin: number | null;
  targetRepMax: number | null;
  currentWeight: number | null;
  lastSessionReps: number[];
  previousSessionReps: number[];
  status: ProgressStatus;
  sessionsAtCurrentWeight: number;
  readyToIncrease: boolean;
  sourceWorkouts: SourceWorkout[];
  /** Previous session's working weight (kg), or null with only one session. */
  previousWeight: number | null;
  /** Up to the last 5 sessions' working (first-set) weights (kg), oldest to newest. */
  weightTrend: number[];
};

export type SetWithSession = {
  sessionId: string;
  setNumber: number;
  weight: number;
  reps: number;
  completedAt: Date;
  templateName: string;
};

export type SessionGroup = {
  weight: number;
  reps: number[];
  completedAt: Date;
  templateName: string;
  maxWeight: number;
};

/**
 * Group an exercise's sets by session, ordered newest session first and by set number
 * within a session. `weight` is the session's first set's weight.
 */
export function groupSetsBySessionNewestFirst(sets: SetWithSession[]): Map<string, SessionGroup> {
  const sorted = [...sets].sort(
    (a, b) =>
      b.completedAt.getTime() - a.completedAt.getTime() ||
      // completedAt is stored in whole seconds; break ties deterministically (ids start with a creation timestamp)
      b.sessionId.localeCompare(a.sessionId) ||
      a.setNumber - b.setNumber
  );
  const groups = new Map<string, SessionGroup>();
  for (const set of sorted) {
    const existing = groups.get(set.sessionId);
    if (existing) {
      existing.reps.push(set.reps);
      existing.maxWeight = Math.max(existing.maxWeight, set.weight);
    } else {
      groups.set(set.sessionId, {
        weight: set.weight,
        reps: [set.reps],
        completedAt: set.completedAt,
        templateName: set.templateName,
        maxWeight: set.weight,
      });
    }
  }
  return groups;
}

export type ProgressiveOverloadOptions = {
  sessionId?: string;
  templateId?: string;
};

export function determineStatus(
  lastReps: number[],
  prevReps: number[],
  targetMax: number,
  sessionsAtWeight: number,
  /** True when the latest session's weight is above the previous session's. */
  weightIncreased: boolean = false
): { status: ProgressStatus; readyToIncrease: boolean } {
  if (lastReps.length === 0) {
    return { status: 'maintaining', readyToIncrease: false };
  }

  // Check if all reps hit target max
  const allHitMax = lastReps.every(r => r >= targetMax);
  if (allHitMax) {
    return { status: 'progressing', readyToIncrease: true };
  }

  // Moving up in weight is progress, even if reps dipped at the new weight
  if (weightIncreased) {
    return { status: 'progressing', readyToIncrease: false };
  }

  // Check if stalled (3+ sessions at same weight without progress)
  if (sessionsAtWeight >= 3) {
    // Compare to previous session
    if (prevReps.length > 0) {
      const lastTotal = lastReps.reduce((a, b) => a + b, 0);
      const prevTotal = prevReps.reduce((a, b) => a + b, 0);
      if (lastTotal <= prevTotal) {
        return { status: 'stalled', readyToIncrease: false };
      }
    } else {
      return { status: 'stalled', readyToIncrease: false };
    }
  }

  // Check for progression (more reps than previous)
  if (prevReps.length > 0) {
    const lastTotal = lastReps.reduce((a, b) => a + b, 0);
    const prevTotal = prevReps.reduce((a, b) => a + b, 0);
    if (lastTotal > prevTotal) {
      return { status: 'progressing', readyToIncrease: false };
    }
  }

  return { status: 'maintaining', readyToIncrease: false };
}

export type ProgressExercise = { id: string; name: string; equipment: string; primaryMuscle: string };

/**
 * One exercise's progress from its completed sets (any order): the latest session against the
 * one before, with `targets` from the template it's judged against. Shared by Insights and the
 * Workout tab's "Next up" section.
 */
export function computeExerciseProgress(
  exercise: ProgressExercise,
  targets: { targetRepMin: number | null; targetRepMax: number | null },
  allSets: SetWithSession[]
): ExerciseProgress {
  const base = {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    equipment: exercise.equipment,
    primaryMuscle: exercise.primaryMuscle,
    targetRepMin: targets.targetRepMin,
    targetRepMax: targets.targetRepMax,
  };
  if (allSets.length === 0) {
    return {
      ...base,
      currentWeight: null,
      lastSessionReps: [],
      previousSessionReps: [],
      status: 'maintaining',
      sessionsAtCurrentWeight: 0,
      readyToIncrease: false,
      sourceWorkouts: [],
      previousWeight: null,
      weightTrend: [],
    };
  }

  // Group by session, newest session first (the query returns set_logs unordered)
  const sessionGroups = groupSetsBySessionNewestFirst(allSets);
  const sourceWorkouts: SourceWorkout[] = Array.from(sessionGroups.entries()).map(([sessionId, data]) => ({
    sessionId,
    templateName: data.templateName || null,
    date: data.completedAt,
    maxWeight: data.maxWeight,
  }));

  const sessions = Array.from(sessionGroups.values());
  const lastSession = sessions[0];
  const prevSession = sessions[1];

  // Count sessions at current weight
  let sessionsAtWeight = 0;
  for (const session of sessions) {
    // Weights within 0.1 kg are the same plate load (lb entries round differently across apps)
    if (Math.abs(session.weight - lastSession.weight) < SAME_WEIGHT_KG) {
      sessionsAtWeight++;
    } else {
      break;
    }
  }

  const { status, readyToIncrease } = determineStatus(
    lastSession.reps,
    prevSession?.reps || [],
    targets.targetRepMax ?? 12,
    sessionsAtWeight,
    prevSession !== undefined && lastSession.weight > prevSession.weight + SAME_WEIGHT_KG
  );

  return {
    ...base,
    currentWeight: lastSession.weight,
    lastSessionReps: lastSession.reps,
    previousSessionReps: prevSession?.reps || [],
    status,
    sessionsAtCurrentWeight: sessionsAtWeight,
    readyToIncrease,
    sourceWorkouts,
    previousWeight: prevSession?.weight ?? null,
    // Same measure as currentWeight / previousWeight: each session's working (first-set) weight
    weightTrend: sessions.slice(0, 5).map(sg => sg.weight).reverse(),
  };
}

export function useProgressiveOverload(options?: ProgressiveOverloadOptions) {
  const [exerciseProgress, setExerciseProgress] = useState<ExerciseProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchProgress = useCallback(async () => {
    try {
      setLoading(true);

      // Get all exercises that have been used in templates
      const templateExercisesList = await db
        .select({
          exerciseId: templateExercises.exerciseId,
          targetRepMin: templateExercises.targetRepMin,
          targetRepMax: templateExercises.targetRepMax,
        })
        .from(templateExercises);

      // Get unique exercise IDs
      const exerciseIds = [...new Set(templateExercisesList.map(te => te.exerciseId))];

      if (exerciseIds.length === 0) {
        setExerciseProgress([]);
        setError(null);
        return;
      }

      // Batch query: Get all exercise details
      const exerciseDetailsList = fetchExercisesByIds(exerciseIds);
      const exerciseMap = new Map(exerciseDetailsList.map(e => [e.id, e]));

      // Fetch sessions once (same for all exercises based on options)
      let completedSessions: { id: string; completedAt: Date | null; templateId: string | null; templateName: string }[];

      if (options?.sessionId) {
        completedSessions = await db
          .select({
            id: workoutSessions.id,
            completedAt: workoutSessions.completedAt,
            templateId: workoutSessions.templateId,
            templateName: workoutSessions.templateName,
          })
          .from(workoutSessions)
          .where(and(
            isNotNull(workoutSessions.completedAt),
            eq(workoutSessions.id, options.sessionId)
          ))
          .orderBy(desc(workoutSessions.completedAt));
      } else if (options?.templateId) {
        completedSessions = await db
          .select({
            id: workoutSessions.id,
            completedAt: workoutSessions.completedAt,
            templateId: workoutSessions.templateId,
            templateName: workoutSessions.templateName,
          })
          .from(workoutSessions)
          .where(and(
            isNotNull(workoutSessions.completedAt),
            eq(workoutSessions.templateId, options.templateId)
          ))
          .orderBy(desc(workoutSessions.completedAt));
      } else {
        completedSessions = await db
          .select({
            id: workoutSessions.id,
            completedAt: workoutSessions.completedAt,
            templateId: workoutSessions.templateId,
            templateName: workoutSessions.templateName,
          })
          .from(workoutSessions)
          .where(isNotNull(workoutSessions.completedAt))
          .orderBy(desc(workoutSessions.completedAt));
      }

      const sessionIds = completedSessions.map(s => s.id);
      const sessionMap = new Map(completedSessions.map(s => [s.id, s]));

      // Batch query: Get all set logs for all exercises in all sessions at once
      const allSetLogs = sessionIds.length > 0 && exerciseIds.length > 0
        ? await db
            .select()
            .from(setLogs)
            .where(
              and(
                inArray(setLogs.sessionId, sessionIds),
                inArray(setLogs.exerciseId, exerciseIds)
              )
            )
        : [];

      // Group set logs by exerciseId for efficient lookup
      const setLogsByExercise = new Map<string, typeof allSetLogs>();
      for (const log of allSetLogs) {
        const existing = setLogsByExercise.get(log.exerciseId);
        if (existing) {
          existing.push(log);
        } else {
          setLogsByExercise.set(log.exerciseId, [log]);
        }
      }

      const progressList: ExerciseProgress[] = [];

      // Process each exercise using the pre-fetched data (no additional queries)
      for (const exerciseId of exerciseIds) {
        const exercise = exerciseMap.get(exerciseId);
        if (!exercise) continue;

        const templateEx = templateExercisesList.find(te => te.exerciseId === exerciseId);
        if (!templateEx) continue;

        const exerciseSets = setLogsByExercise.get(exerciseId) || [];

        const allSets: SetWithSession[] = exerciseSets
          .filter(set => sessionMap.has(set.sessionId))
          .map(set => {
            const session = sessionMap.get(set.sessionId)!;
            return {
              sessionId: set.sessionId,
              setNumber: set.setNumber,
              weight: set.weight,
              reps: set.reps,
              completedAt: session.completedAt!,
              templateName: session.templateName,
            };
          });

        progressList.push(
          computeExerciseProgress(
            { id: exerciseId, name: exercise.name, equipment: exercise.equipment, primaryMuscle: exercise.primaryMuscle },
            templateEx,
            allSets
          )
        );
      }

      // Sort: stalled first, then progressing, then maintaining
      progressList.sort((a, b) => {
        const order = { stalled: 0, progressing: 1, maintaining: 2 };
        return order[a.status] - order[b.status];
      });

      setExerciseProgress(progressList);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch progress'));
    } finally {
      setLoading(false);
    }
  }, [options?.sessionId, options?.templateId]);

  useEffect(() => {
    fetchProgress();
  }, [fetchProgress]);

  return { exerciseProgress, loading, error, refetch: fetchProgress };
}
