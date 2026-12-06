import { useState, useEffect, useCallback } from 'react';
import { db } from '@/db';
import { setLogs, workoutSessions, templateExercises } from '@/db/schema';
import { eq, desc, isNotNull, and, inArray } from 'drizzle-orm';
import { fetchExercisesByIds } from '@/db/queries';
import { judge, sessionsNewestFirst, type ProgSet, type ProgressStatus } from '@/utils/progression';

export type { ProgressStatus } from '@/utils/progression';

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
  /** Up to the last 5 sessions' working (heaviest working set) weights (kg), oldest to newest. */
  weightTrend: number[];
};

/** One completed set of a lift, with its session. */
export type SetWithSession = ProgSet;

export type ProgressiveOverloadOptions = {
  sessionId?: string;
  templateId?: string;
};

export type ProgressExercise = { id: string; name: string; equipment: string; primaryMuscle: string };

/**
 * One exercise's progress from its completed sets (any order): the latest session judged by the
 * shared rule (utils/progression.ts), with `targets` from the template it's judged against.
 * Shared by Insights, the Workout tab's "Next up" and the workout screen's suggestion.
 */
export function computeExerciseProgress(
  exercise: ProgressExercise,
  targets: { targetRepMin: number | null; targetRepMax: number | null },
  allSets: SetWithSession[],
  /** Judge the lift's latest session on this workout day (workoutKey), when it has one. */
  dayKey?: string
): ExerciseProgress {
  const base = {
    exerciseId: exercise.id,
    exerciseName: exercise.name,
    equipment: exercise.equipment,
    primaryMuscle: exercise.primaryMuscle,
    targetRepMin: targets.targetRepMin,
    targetRepMax: targets.targetRepMax,
  };
  const all = sessionsNewestFirst(allSets);
  const onDay = dayKey ? all.findIndex(s => s.day === dayKey) : -1;
  // From the judged session back: later sessions on other days don't count here
  const sessions = onDay > 0 ? all.slice(onDay) : all;
  const last = sessions[0];
  if (!last) {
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

  const verdict = judge(sessions, targets.targetRepMax);
  const prev = verdict.previous >= 0 ? sessions[verdict.previous] : undefined;
  return {
    ...base,
    currentWeight: last.weight,
    lastSessionReps: last.reps,
    previousSessionReps: prev?.reps ?? [],
    status: verdict.status,
    sessionsAtCurrentWeight: verdict.sessionsAtWeight,
    readyToIncrease: verdict.readyToIncrease,
    sourceWorkouts: sessions.map(s => ({
      sessionId: s.sessionId,
      templateName: s.templateName || null,
      date: s.completedAt,
      maxWeight: s.maxWeight,
    })),
    previousWeight: prev?.weight ?? null,
    weightTrend: sessions.slice(0, 5).map(s => s.weight).reverse(),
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
          templateId: templateExercises.templateId,
          exerciseId: templateExercises.exerciseId,
          targetRepMin: templateExercises.targetRepMin,
          targetRepMax: templateExercises.targetRepMax,
        })
        .from(templateExercises);
      // Targets by workout and lift: a lift is judged against the workout it was last done in
      const targetsByTemplate = new Map<string, { targetRepMin: number | null; targetRepMax: number | null }>();
      for (const te of templateExercisesList) {
        const key = `${te.templateId}|${te.exerciseId}`;
        if (!targetsByTemplate.has(key)) targetsByTemplate.set(key, te);
      }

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

        const fallbackTargets = templateExercisesList.find(te => te.exerciseId === exerciseId);
        if (!fallbackTargets) continue;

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
              rir: set.rir,
              isWarmup: set.isWarmup,
            };
          });

        // The latest session's workout decides the rep range (completedSessions is newest first)
        // The session the rule judges (same ordering and working-set rules), and its workout
        const judged = sessionsNewestFirst(allSets)[0];
        const latest = judged ? sessionMap.get(judged.sessionId) : undefined;
        const targets =
          (latest?.templateId ? targetsByTemplate.get(`${latest.templateId}|${exerciseId}`) : undefined) ?? fallbackTargets;

        progressList.push(
          computeExerciseProgress(
            { id: exerciseId, name: exercise.name, equipment: exercise.equipment, primaryMuscle: exercise.primaryMuscle },
            targets,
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
