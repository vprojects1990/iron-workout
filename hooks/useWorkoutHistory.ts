import { useState, useEffect, useCallback } from 'react';
import { db } from '@/db';
import { workoutSessions, setLogs, exercises } from '@/db/schema';
import { and, eq, desc, isNotNull } from 'drizzle-orm';
import type { WorkoutHistoryItem, ExerciseDetail } from '@/types';
import { fetchSessionSetStats, fetchExercisesByIds, fetchPreviousBests } from '@/db/queries';
import { bestsOf, beats } from '@/utils/records';
import { countPRsBySession, prSetFlags } from '@/utils/historyRecords';
import { logError } from '@/utils/errorLog';

export type { WorkoutHistoryItem, ExerciseDetail } from '@/types';

export function useWorkoutHistory() {
  const [history, setHistory] = useState<WorkoutHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchHistory = useCallback(async () => {
    try {
      setLoading(true);

      // Get all completed sessions
      const sessions = await db
        .select()
        .from(workoutSessions)
        .where(isNotNull(workoutSessions.completedAt))
        .orderBy(desc(workoutSessions.completedAt));

      if (sessions.length === 0) {
        setHistory([]);
        setError(null);
        return;
      }

      // Batch query: Get aggregated set data for all sessions
      const sessionIds = sessions.map(s => s.id);
      const statsMap = fetchSessionSetStats(sessionIds);

      // PR count per session, worked out in one pass over every completed set. A failure here
      // only hides the PR badges; History itself still loads
      let prCounts = new Map<string, number>();
      try {
        // A join, not a list of session ids: years of workouts would pass SQLite's limit on
        // bound parameters in one query
        const logs = await db
          .select({ sessionId: setLogs.sessionId, exerciseId: setLogs.exerciseId, weight: setLogs.weight, reps: setLogs.reps })
          .from(setLogs)
          .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
          // A warm-up never sets a record
          .where(and(isNotNull(workoutSessions.completedAt), eq(setLogs.isWarmup, false)));
        prCounts = countPRsBySession(
          sessions.map(s => ({ id: s.id, startedAt: s.startedAt })),
          logs
        );
      } catch (e) {
        logError('history-pr-counts', e);
      }

      const names = new Map<string, string[]>();
      const movements = await db.selectDistinct({ session: setLogs.sessionId, name: exercises.name })
        .from(setLogs).innerJoin(exercises, eq(exercises.id, setLogs.exerciseId))
        .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
        .where(isNotNull(workoutSessions.completedAt));
      for (const { session, name } of movements) {
        const list = names.get(session) ?? [];
        list.push(name);
        names.set(session, list);
      }

      // Build history items without additional queries
      const historyItems: WorkoutHistoryItem[] = sessions
        .filter(session => session.completedAt !== null)
        .map(session => {
          const stats = statsMap.get(session.id);
          return {
            id: session.id,
            templateId: session.templateId,
            exerciseNames: names.get(session.id),
            templateName: session.templateName,
            completedAt: session.completedAt!,
            durationSeconds: session.durationSeconds || 0,
            exerciseCount: stats?.exerciseCount ?? 0,
            totalSets: stats?.totalSets ?? 0,
            totalVolume: stats?.totalVolume ?? 0,
            prCount: prCounts.get(session.id) ?? 0,
          };
        });

      setHistory(historyItems);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch history'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  return { history, loading, error, refetch: fetchHistory };
}

/** @param refreshKey change it to reload the same session (e.g. after its sets were edited) */
export function useWorkoutDetails(sessionId: string | null, refreshKey = 0) {
  // Details are tagged with the session they belong to: a recycled list cell must never
  // show another session's sets while its own query is in flight.
  const [result, setResult] = useState<{ sessionId: string; details: ExerciseDetail[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    if (!sessionId) {
      setResult(null);
      return;
    }

    const currentSessionId = sessionId;
    let cancelled = false;

    async function fetchDetails() {
      try {
        setLoading(true);

        // Get session to know the date
        const sessions = await db
          .select()
          .from(workoutSessions)
          .where(eq(workoutSessions.id, currentSessionId))
          .limit(1);

        const session = sessions[0];
        if (!session) {
          if (!cancelled) setResult({ sessionId: currentSessionId, details: [] });
          return;
        }

        // Get all set logs for this session
        const logs = await db
          .select({
            exerciseId: setLogs.exerciseId,
            reps: setLogs.reps,
            weight: setLogs.weight,
            setNumber: setLogs.setNumber,
            rir: setLogs.rir,
            isWarmup: setLogs.isWarmup,
          })
          .from(setLogs)
          .where(eq(setLogs.sessionId, currentSessionId))
          .orderBy(setLogs.setNumber);

        // Get unique exercise IDs
        const exerciseIds = [...new Set(logs.map(l => l.exerciseId))];

        if (exerciseIds.length === 0) {
          if (!cancelled) setResult({ sessionId: currentSessionId, details: [] });
          return;
        }

        // Batch query: Get all exercise details
        const exerciseData = fetchExercisesByIds(exerciseIds);
        const exerciseMap = new Map(exerciseData.map(e => [e.id, e]));

        // Batch query: bests from earlier completed workouts, for the PR tag
        const previousBests = fetchPreviousBests(exerciseIds, { before: session.startedAt });

        // Build exercise details without additional queries
        const exerciseDetails: ExerciseDetail[] = exerciseIds.map(exerciseId => {
          const exercise = exerciseMap.get(exerciseId);
          const exerciseLogs = logs.filter(l => l.exerciseId === exerciseId);
          // Warm-ups are listed but don't count: not the heaviest, not a PR
          const working = exerciseLogs.filter(l => !l.isWarmup);
          const maxWeight = working.reduce((m, l) => (l.weight > m ? l.weight : m), 0);
          // Same rule as the live celebration: a new heaviest weight or best e1RM, and never
          // on the first workout that included the exercise
          const previous = previousBests.get(exerciseId);
          const bests = bestsOf(working);
          const isPR = !!previous && !!bests && beats(bests, previous) !== null;
          const workingFlags = prSetFlags(working, previous ?? null);
          let w = 0;
          const setFlags = exerciseLogs.map(l => (l.isWarmup ? false : workingFlags[w++] ?? false));

          return {
            exerciseId,
            name: exercise?.name || 'Unknown',
            equipment: exercise?.equipment || 'unknown',
            sets: exerciseLogs.map((l, i) => ({ reps: l.reps, weight: l.weight, isPR: setFlags[i] ?? false, rir: l.rir, isWarmup: l.isWarmup })),
            maxWeight,
            isPR,
          };
        });

        if (cancelled) return;
        setResult({ sessionId: currentSessionId, details: exerciseDetails });
        setError(null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e : new Error('Failed to fetch details'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void fetchDetails();
    return () => {
      cancelled = true;
    };
  }, [sessionId, refreshKey]);

  const ready = sessionId !== null && result?.sessionId === sessionId;
  return {
    details: ready ? result.details : [],
    // Until this session's details arrive, report loading (covers the first frame and recycled cells)
    loading: sessionId !== null && (loading || !ready),
    error,
  };
}

// Hook for history mutations
export function useHistoryMutations() {
  async function deleteWorkoutSession(sessionId: string): Promise<void> {
    db.transaction((tx) => {
      // Delete all set logs for this session
      tx
        .delete(setLogs)
        .where(eq(setLogs.sessionId, sessionId)).run();

      // Delete the session itself
      tx
        .delete(workoutSessions)
        .where(eq(workoutSessions.id, sessionId)).run();
    });
  }

  return { deleteWorkoutSession };
}
