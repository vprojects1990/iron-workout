import { useCallback, useEffect, useRef, useState } from 'react';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '@/db';
import { setLogs, workoutSessions, workoutTemplates } from '@/db/schema';
import { fetchTemplateExercisesWithDetails } from '@/db/queries';
import { computeExerciseProgress, type ExerciseProgress, type SetWithSession } from './useProgressiveOverload';
import { logError } from '@/utils/errorLog';
import { workoutKey } from '@/utils/historyRecords';

type TemplateExercise = {
  exerciseId: string;
  name: string;
  equipment: string;
  primaryMuscle: string;
  targetRepMin: number | null;
  targetRepMax: number | null;
};

type SetRow = SetWithSession & { exerciseId: string };

/**
 * Progress for each exercise of one workout, in the workout's order, judged against that
 * workout's own rep targets: each lift's latest session on this workout day (`dayKey`), or its
 * latest session anywhere when it hasn't been done on this day yet.
 */
export function buildSessionProgress(
  exercises: readonly TemplateExercise[],
  sets: readonly SetRow[],
  dayKey?: string
): ExerciseProgress[] {
  const byExercise = new Map<string, SetWithSession[]>();
  for (const s of sets) {
    const list = byExercise.get(s.exerciseId);
    if (list) list.push(s);
    else byExercise.set(s.exerciseId, [s]);
  }
  const seen = new Set<string>();
  return exercises
    .filter(e => !seen.has(e.exerciseId) && seen.add(e.exerciseId))
    .map(e =>
      computeExerciseProgress(
        { id: e.exerciseId, name: e.name, equipment: e.equipment, primaryMuscle: e.primaryMuscle },
        e,
        byExercise.get(e.exerciseId) ?? [],
        dayKey
      )
    );
}

/**
 * The Workout tab's "Next up" data. Null templateId gives nothing (and no queries).
 * `loaded` is only true for results of the current templateId, so a change of workout never
 * shows the previous workout's lifts, and a slower older request can't overwrite a newer one.
 */
export function useNextSessionProgress(templateId: string | null) {
  const [state, setState] = useState<{ id: string | null; progress: ExerciseProgress[]; exerciseCount: number } | null>(null);
  const request = useRef(0);

  const refetch = useCallback(async () => {
    const req = ++request.current;
    const done = (progress: ExerciseProgress[], exerciseCount: number) => {
      if (req === request.current) setState({ id: templateId, progress, exerciseCount });
    };
    if (!templateId) {
      done([], 0);
      return;
    }
    try {
      const exercises = fetchTemplateExercisesWithDetails(templateId);
      const template = await db
        .select({ name: workoutTemplates.name })
        .from(workoutTemplates)
        .where(eq(workoutTemplates.id, templateId))
        .limit(1);
      const dayKey = template[0] ? workoutKey(template[0].name) || undefined : undefined;
      const ids = [...new Set(exercises.map(e => e.exerciseId))];
      const rows =
        ids.length === 0
          ? []
          : await db
              .select({
                exerciseId: setLogs.exerciseId,
                sessionId: setLogs.sessionId,
                setNumber: setLogs.setNumber,
                weight: setLogs.weight,
                reps: setLogs.reps,
                rir: setLogs.rir,
                isWarmup: setLogs.isWarmup,
                completedAt: workoutSessions.completedAt,
                templateName: workoutSessions.templateName,
              })
              .from(setLogs)
              .innerJoin(workoutSessions, eq(setLogs.sessionId, workoutSessions.id))
              .where(and(inArray(setLogs.exerciseId, ids), isNotNull(workoutSessions.completedAt)));
      const sets: SetRow[] = rows.flatMap(r => (r.completedAt ? [{ ...r, completedAt: r.completedAt }] : []));
      done(buildSessionProgress(exercises, sets, dayKey), exercises.length);
    } catch (e) {
      // A side section: never break the Workout tab over it
      logError('next-session-progress', e);
      done([], 0);
    }
  }, [templateId]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const current = state !== null && state.id === templateId;
  return {
    progress: current ? state.progress : [],
    exerciseCount: current ? state.exerciseCount : 0,
    loaded: current,
    refetch,
  };
}
