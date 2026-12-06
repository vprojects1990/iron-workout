import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { and, eq, isNotNull } from 'drizzle-orm';
import { db } from '@/db';
import { exercises, setLogs, workoutSessions } from '@/db/schema';
import { buildExerciseHistory, type HistorySession } from '@/utils/exerciseHistory';
import { logError } from '@/utils/errorLog';

export type ExerciseHistory = {
  exercise: { id: string; name: string; equipment: string; primaryMuscle: string } | null;
  /** Oldest first. */
  sessions: HistorySession[];
};

/** Every completed session that included this exercise. Re-read whenever the screen gains focus. */
export function useExerciseHistory(exerciseId: string | undefined) {
  const [data, setData] = useState<ExerciseHistory>({ exercise: null, sessions: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!exerciseId) {
        setLoading(false);
        return;
      }
      try {
        const exercise =
          db
            .select({ id: exercises.id, name: exercises.name, equipment: exercises.equipment, primaryMuscle: exercises.primaryMuscle })
            .from(exercises)
            .where(eq(exercises.id, exerciseId))
            .all()[0] ?? null;
        const rows = db
          .select({
            sessionId: setLogs.sessionId,
            completedAt: workoutSessions.completedAt,
            templateName: workoutSessions.templateName,
            setNumber: setLogs.setNumber,
            weight: setLogs.weight,
            reps: setLogs.reps,
          })
          .from(setLogs)
          .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
          // Working sets only: the chart, bests and sessions are about the work, not the warm-ups
          .where(and(eq(setLogs.exerciseId, exerciseId), isNotNull(workoutSessions.completedAt), eq(setLogs.isWarmup, false)))
          .all();
        setData({
          exercise,
          sessions: buildExerciseHistory(rows.map(r => ({ ...r, completedAt: r.completedAt as Date }))),
        });
        setError(false);
      } catch (e) {
        logError('load-exercise-history', e);
        setError(true);
      } finally {
        setLoading(false);
      }
    }, [exerciseId])
  );

  return { ...data, loading, error };
}
