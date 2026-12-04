import { useCallback, useRef, useState } from 'react';
import { desc, eq, isNotNull } from 'drizzle-orm';
import { db } from '@/db';
import { exercises, setLogs, workoutSessions, workoutTemplates } from '@/db/schema';
import { logError } from '@/utils/errorLog';
import type { InsightExercise, InsightSession, InsightSet } from '@/utils/insights';

export type InsightsData = {
  sessions: InsightSession[];
  sets: InsightSet[];
  exercises: Map<string, InsightExercise>;
  /** Scheduled weekdays and their split, for the consistency plan line. */
  templates: { id: string; splitId: string | null; dayOfWeek: number | null }[];
};

const EMPTY: InsightsData = { sessions: [], sets: [], exercises: new Map(), templates: [] };

/**
 * Everything the Insights charts need, from completed workouts only. Call refetch on focus;
 * each range and filter is worked out from it in memory (utils/insights.ts). Joins rather
 * than id lists, so years of history never hit SQLite's parameter limit.
 */
export function useInsights() {
  const [data, setData] = useState<InsightsData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const request = useRef(0);

  const refetch = useCallback(async () => {
    const req = ++request.current;
    try {
      const sessionRows = await db
        .select({
          id: workoutSessions.id,
          templateId: workoutSessions.templateId,
          templateName: workoutSessions.templateName,
          startedAt: workoutSessions.startedAt,
          completedAt: workoutSessions.completedAt,
          durationSeconds: workoutSessions.durationSeconds,
        })
        .from(workoutSessions)
        .where(isNotNull(workoutSessions.completedAt))
        .orderBy(desc(workoutSessions.completedAt));

      const setRows = await db
        .select({
          sessionId: setLogs.sessionId,
          exerciseId: setLogs.exerciseId,
          setNumber: setLogs.setNumber,
          weight: setLogs.weight,
          reps: setLogs.reps,
          restSeconds: setLogs.restSeconds,
          name: exercises.name,
          primaryMuscle: exercises.primaryMuscle,
        })
        .from(setLogs)
        .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
        .innerJoin(exercises, eq(setLogs.exerciseId, exercises.id))
        .where(isNotNull(workoutSessions.completedAt));

      const templates = await db
        .select({ id: workoutTemplates.id, splitId: workoutTemplates.splitId, dayOfWeek: workoutTemplates.dayOfWeek })
        .from(workoutTemplates);

      const exerciseMap = new Map<string, InsightExercise>();
      const sets: InsightSet[] = setRows.map(r => {
        if (!exerciseMap.has(r.exerciseId)) {
          exerciseMap.set(r.exerciseId, { id: r.exerciseId, name: r.name, primaryMuscle: r.primaryMuscle });
        }
        return {
          sessionId: r.sessionId,
          exerciseId: r.exerciseId,
          setNumber: r.setNumber,
          weight: r.weight,
          reps: r.reps,
          restSeconds: r.restSeconds,
        };
      });
      const sessions: InsightSession[] = sessionRows.flatMap(s =>
        s.completedAt ? [{ ...s, completedAt: s.completedAt }] : []
      );

      if (req !== request.current) return;
      setData({ sessions, sets, exercises: exerciseMap, templates });
      setError(null);
    } catch (e) {
      logError('insights-load', e);
      if (req === request.current) setError(e instanceof Error ? e : new Error('Failed to load insights'));
    } finally {
      if (req === request.current) setLoading(false);
    }
  }, []);

  // No mount effect: the screen loads on focus (which also runs first), so this never loads twice
  return { data, loading, error, refetch };
}
