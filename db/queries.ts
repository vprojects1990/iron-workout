import { db } from '@/db';
import {
  exercises,
  templateExercises,
  workoutSessions,
  workoutTemplates,
  setLogs,
} from '@/db/schema';
import type { Exercise } from '@/db/schema';
import { eq, ne, and, inArray, lt, asc, desc, isNotNull, sql } from 'drizzle-orm';
import { bestsOf, type Bests } from '@/utils/records';

// ============================================================================
// Template Queries
// ============================================================================

/**
 * Batch-fetch exercise counts and last-performed dates for a list of templates.
 * Extracted from useWorkoutTemplates (was local `fetchTemplateDetails`) and
 * useWorkoutDashboard (was inline duplicate).
 */
export function fetchTemplateDetails(templateIds: string[]): {
  exerciseCounts: Map<string, number>;
  lastPerformed: Map<string, Date | null>;
} {
  if (templateIds.length === 0) {
    return { exerciseCounts: new Map(), lastPerformed: new Map() };
  }

  const exerciseCountResults = db
    .select({
      templateId: templateExercises.templateId,
      count: sql<number>`COUNT(*)`,
    })
    .from(templateExercises)
    .where(inArray(templateExercises.templateId, templateIds))
    .groupBy(templateExercises.templateId)
    .all();

  const exerciseCounts = new Map(
    exerciseCountResults.map(r => [r.templateId, r.count])
  );

  const lastSessions = db
    .select({
      templateId: workoutSessions.templateId,
      completedAt: sql<number>`MAX(${workoutSessions.completedAt})`,
    })
    .from(workoutSessions)
    .where(inArray(workoutSessions.templateId, templateIds))
    .groupBy(workoutSessions.templateId)
    .all();

  // SQL aggregates on timestamp columns return raw epoch seconds
  const lastPerformed = new Map(
    lastSessions.map(s => [
      s.templateId!,
      s.completedAt ? new Date(s.completedAt * 1000) : null,
    ])
  );

  return { exerciseCounts, lastPerformed };
}

/**
 * Fetch template exercises with joined exercise details for a single template.
 * Used by useTemplateExercises and useProgressiveOverload.
 */
export function fetchTemplateExercisesWithDetails(templateId: string) {
  return db
    .select({
      id: templateExercises.id,
      exerciseId: templateExercises.exerciseId,
      name: exercises.name,
      equipment: exercises.equipment,
      primaryMuscle: exercises.primaryMuscle,
      targetRepMin: templateExercises.targetRepMin,
      targetRepMax: templateExercises.targetRepMax,
      targetSets: templateExercises.targetSets,
      restSeconds: templateExercises.restSeconds,
      orderIndex: templateExercises.orderIndex,
    })
    .from(templateExercises)
    .innerJoin(exercises, eq(templateExercises.exerciseId, exercises.id))
    .where(eq(templateExercises.templateId, templateId))
    .orderBy(templateExercises.orderIndex)
    .all();
}

// ============================================================================
// Exercise Queries
// ============================================================================

/**
 * Fetch exercises by an array of IDs.
 * Used by useWorkoutHistory, ActiveWorkoutContext, and useProgressiveOverload.
 */
export function fetchExercisesByIds(exerciseIds: string[]): Exercise[] {
  if (exerciseIds.length === 0) return [];

  return db
    .select()
    .from(exercises)
    .where(inArray(exercises.id, exerciseIds))
    .all();
}

// ============================================================================
// Set Log Queries
// ============================================================================

export type SessionStats = {
  exerciseCount: number;
  totalSets: number;
  totalVolume: number;
};

/** A set from last time: kg and reps, flagged when it was a warm-up. */
export type PreviousSet = { weight: number; reps: number; isWarmup?: boolean };

/**
 * Batch-fetch aggregated set stats (exercise count, total sets, volume) for
 * multiple sessions. Used by useWorkoutHistory.
 */
export function fetchSessionSetStats(
  sessionIds: string[]
): Map<string, SessionStats> {
  if (sessionIds.length === 0) return new Map();

  const stats = db
    .select({
      sessionId: setLogs.sessionId,
      exerciseCount: sql<number>`COUNT(DISTINCT ${setLogs.exerciseId})`,
      totalSets: sql<number>`COUNT(*)`,
      totalVolume: sql<number>`COALESCE(SUM(${setLogs.weight} * ${setLogs.reps}), 0)`,
    })
    .from(setLogs)
    // Warm-ups are shown but not counted
    .where(and(inArray(setLogs.sessionId, sessionIds), eq(setLogs.isWarmup, false)))
    .groupBy(setLogs.sessionId)
    .all();

  return new Map(
    stats.map(s => [
      s.sessionId,
      {
        exerciseCount: s.exerciseCount,
        totalSets: s.totalSets,
        totalVolume: s.totalVolume,
      },
    ])
  );
}

/**
 * Best weight and best estimated 1RM per exercise from earlier **completed** workouts
 * (a workout still in progress never counts). Used for PRs in the active workout and History.
 * @param before only sessions that started before this time (History: the session's own start)
 * @param excludeSessionId leave out this session (the active workout)
 */
export function fetchPreviousBests(
  exerciseIds: string[],
  { before, excludeSessionId }: { before?: Date; excludeSessionId?: string } = {}
): Map<string, Bests> {
  if (exerciseIds.length === 0) return new Map();

  // A warm-up never sets a record
  const conditions = [inArray(setLogs.exerciseId, exerciseIds), isNotNull(workoutSessions.completedAt), eq(setLogs.isWarmup, false)];
  if (before) conditions.push(lt(workoutSessions.startedAt, before));
  if (excludeSessionId) conditions.push(ne(workoutSessions.id, excludeSessionId));

  const rows = db
    .select({ exerciseId: setLogs.exerciseId, weight: setLogs.weight, reps: setLogs.reps })
    .from(setLogs)
    .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
    .where(and(...conditions))
    .all();

  const byExercise = new Map<string, { weight: number; reps: number }[]>();
  for (const r of rows) {
    const list = byExercise.get(r.exerciseId) ?? [];
    list.push(r);
    byExercise.set(r.exerciseId, list);
  }
  const result = new Map<string, Bests>();
  for (const [id, sets] of byExercise) {
    const bests = bestsOf(sets);
    if (bests) result.set(id, bests);
  }
  return result;
}

/**
 * For each exercise, the sets from the most recent completed session that included it,
 * ordered by set number. Weights are in kg (storage unit).
 * Used to prefill the active workout with "last time" values; warm-ups are flagged so they
 * line up with warm-ups (see utils/previousSets.ts).
 */
export function fetchLastSessionSets(
  exerciseIds: string[],
  excludeSessionId?: string
): Map<string, PreviousSet[]> {
  if (exerciseIds.length === 0) return new Map();

  // Only rows from each exercise's most recent completed session (correlated subquery),
  // so this stays small no matter how much history exists.
  const latestSessionForExercise = sql`(
    SELECT l2.session_id FROM set_logs l2
    INNER JOIN workout_sessions s2 ON s2.id = l2.session_id
    WHERE l2.exercise_id = ${setLogs.exerciseId}
      AND s2.completed_at IS NOT NULL
      ${excludeSessionId ? sql`AND s2.id <> ${excludeSessionId}` : sql``}
    ORDER BY s2.completed_at DESC
    LIMIT 1
  )`;

  const rows = db
    .select({
      exerciseId: setLogs.exerciseId,
      sessionId: setLogs.sessionId,
      weight: setLogs.weight,
      reps: setLogs.reps,
      isWarmup: setLogs.isWarmup,
    })
    .from(setLogs)
    .where(and(inArray(setLogs.exerciseId, exerciseIds), eq(setLogs.sessionId, latestSessionForExercise)))
    .orderBy(asc(setLogs.setNumber))
    .all();

  return pickLatestSessionSets(rows);
}

/**
 * Given set rows ordered newest session first (then by set number), keep only the
 * sets from the newest session per exercise.
 */
export function pickLatestSessionSets(
  rows: { exerciseId: string; sessionId: string; weight: number; reps: number; isWarmup?: boolean }[]
): Map<string, PreviousSet[]> {
  const latestSession = new Map<string, string>();
  const result = new Map<string, PreviousSet[]>();
  for (const row of rows) {
    const seen = latestSession.get(row.exerciseId);
    if (seen === undefined) latestSession.set(row.exerciseId, row.sessionId);
    else if (seen !== row.sessionId) continue;
    const list = result.get(row.exerciseId) ?? [];
    list.push(row.isWarmup ? { weight: row.weight, reps: row.reps, isWarmup: true } : { weight: row.weight, reps: row.reps });
    result.set(row.exerciseId, list);
  }
  return result;
}

/** Most recent completed sessions, newest first (for the Insights session filter). */
export function fetchRecentSessions(limit: number): { id: string; templateName: string; completedAt: Date }[] {
  return db
    .select({
      id: workoutSessions.id,
      templateName: workoutSessions.templateName,
      completedAt: workoutSessions.completedAt,
    })
    .from(workoutSessions)
    .where(isNotNull(workoutSessions.completedAt))
    .orderBy(desc(workoutSessions.completedAt))
    .limit(limit)
    .all()
    .filter((s): s is { id: string; templateName: string; completedAt: Date } => s.completedAt !== null);
}

/**
 * Every template's split and weekday, for working out the next scheduled workout (the finished
 * template is included even without a weekday, so its split is known).
 */
export function fetchTemplateSchedule(): {
  id: string;
  splitId: string | null;
  name: string;
  dayOfWeek: number | null;
  orderIndex: number;
}[] {
  return db
    .select({
      id: workoutTemplates.id,
      splitId: workoutTemplates.splitId,
      name: workoutTemplates.name,
      dayOfWeek: workoutTemplates.dayOfWeek,
      orderIndex: workoutTemplates.orderIndex,
    })
    .from(workoutTemplates)
    .all();
}

/**
 * The exercises logged most recently, newest first, one entry each (finished workouts only).
 * For the picker's Recent group.
 */
export function fetchRecentExerciseIds(limit: number): string[] {
  const lastDone = sql<number>`max(${workoutSessions.completedAt})`;
  return db
    .select({ exerciseId: setLogs.exerciseId, lastDone })
    .from(setLogs)
    .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
    .where(isNotNull(workoutSessions.completedAt))
    .groupBy(setLogs.exerciseId)
    // Within one workout every exercise has the same finish time: the one logged last comes first
    .orderBy(desc(lastDone), desc(sql`max(${setLogs}.rowid)`))
    .limit(limit)
    .all()
    .map(r => r.exerciseId);
}

/** How long the last few finished sessions of a workout took, in seconds, newest first. */
export function fetchRecentDurations(templateId: string, limit: number): number[] {
  return db
    .select({ durationSeconds: workoutSessions.durationSeconds })
    .from(workoutSessions)
    .where(and(eq(workoutSessions.templateId, templateId), isNotNull(workoutSessions.completedAt), isNotNull(workoutSessions.durationSeconds)))
    .orderBy(desc(workoutSessions.completedAt))
    .limit(limit)
    .all()
    .map(r => r.durationSeconds)
    .filter((d): d is number => d !== null && d > 0);
}

/**
 * Working sets logged the last time a workout was finished (warm-ups don't count), or null if
 * it never has been.
 */
export function fetchLastWorkingSetCount(templateId: string): number | null {
  const last = db
    .select({ id: workoutSessions.id })
    .from(workoutSessions)
    .where(and(eq(workoutSessions.templateId, templateId), isNotNull(workoutSessions.completedAt)))
    .orderBy(desc(workoutSessions.completedAt))
    .limit(1)
    .get();
  if (!last) return null;
  const row = db
    .select({ count: sql<number>`COUNT(*)` })
    .from(setLogs)
    .where(and(eq(setLogs.sessionId, last.id), eq(setLogs.isWarmup, false)))
    .get();
  return row && row.count > 0 ? row.count : null;
}
