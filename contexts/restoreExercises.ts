import type { ActiveSetData, ExerciseSettings, WorkoutExercise } from '@/types';
import { startingRows } from '@/utils/templateTargets';

export type LoggedSet = {
  id: string;
  exerciseId: string;
  setNumber: number;
  reps: number;
  weight: number;
  rir?: number | null;
  isWarmup?: boolean;
};
export type ExerciseInfo = { exerciseId: string; name: string; equipment: string; targetSets?: number | null };

const NO_SETTINGS: ExerciseSettings = { restSecondsOverride: null, weightUnitOverride: null };

function buildSets(logged: LoggedSet[], targetCount: number, exerciseId: string, stamp: number, warmupRows = 0): ActiveSetData[] {
  const sets: ActiveSetData[] = [];
  for (let i = 1; i <= targetCount; i++) {
    const done = logged.find(s => s.setNumber === i);
    sets.push({
      id: done?.id ?? `pending-${stamp}-${exerciseId}-${i}`,
      setNumber: i,
      reps: done?.reps ?? null,
      weight: done?.weight ?? null,
      completed: !!done,
      dbSynced: !!done,
      rir: done?.rir ?? null,
      // A logged set keeps its own flag; an open row is a warm-up in the warm-up positions
      isWarmup: done ? done.isWarmup ?? false : i <= warmupRows,
    });
  }
  return sets;
}

/**
 * Rebuild an in-progress workout after an app restart.
 * - Template exercises come back in template order, padded to the template's target sets
 *   (else last session's count; at least 1, and never fewer than the highest logged set).
 * - Each exercise gets its remembered rest and unit from `settingsFor`.
 * - Exercises logged but not in the template (added mid-workout) follow, with one empty
 *   set after their logged ones.
 */
export function mergeRestoredExercises(
  templateExercises: ExerciseInfo[],
  /** Each exercise's sets from last time (warm-ups flagged), for how many rows to open with. */
  previousSets: Map<string, readonly { isWarmup?: boolean }[]>,
  loggedSets: LoggedSet[],
  extraExerciseInfo: ExerciseInfo[],
  settingsFor: (exerciseId: string) => ExerciseSettings = () => NO_SETTINGS
): WorkoutExercise[] {
  const byExercise = new Map<string, LoggedSet[]>();
  for (const set of loggedSets) {
    const list = byExercise.get(set.exerciseId) ?? [];
    list.push(set);
    byExercise.set(set.exerciseId, list);
  }
  const maxLogged = (sets: LoggedSet[]) => sets.reduce((m, s) => Math.max(m, s.setNumber), 0);
  const stamp = Date.now();
  const result: WorkoutExercise[] = [];
  const seen = new Set<string>();

  templateExercises.forEach((ex, index) => {
    // set_logs can't tell two cards of the same exercise apart: logged sets go to the first one
    const logged = seen.has(ex.exerciseId) ? [] : byExercise.get(ex.exerciseId) ?? [];
    seen.add(ex.exerciseId);
    // The same rows the workout opened with (warm-ups first), and never fewer than what's logged
    const rows = startingRows(ex.targetSets, previousSets.get(ex.exerciseId) ?? []);
    const target = Math.max(logged.filter(s => s.isWarmup).length + rows.working, maxLogged(logged));
    result.push({
      id: `${ex.exerciseId}-restored-${stamp}-${index}`,
      exerciseId: ex.exerciseId,
      name: ex.name,
      equipment: ex.equipment,
      sets: buildSets(logged, target, ex.exerciseId, stamp),
      settings: settingsFor(ex.exerciseId),
    });
  });

  for (const [exerciseId, logged] of byExercise) {
    if (seen.has(exerciseId)) continue;
    const info = extraExerciseInfo.find(e => e.exerciseId === exerciseId);
    if (!info) continue;
    result.push({
      id: `${exerciseId}-restored-${stamp}-extra`,
      exerciseId,
      name: info.name,
      equipment: info.equipment,
      sets: buildSets(logged, maxLogged(logged) + 1, exerciseId, stamp),
      settings: settingsFor(exerciseId),
    });
  }
  return result;
}
