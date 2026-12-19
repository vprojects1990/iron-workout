import type { WorkoutExercise } from '@/types/workout';
import type { RestActivityInfo } from '@/utils/restActivity';

import type { PreviousSet } from '@/db/queries';
import { matchPreviousSets, setLabels } from '@/utils/previousSets';

/**
 * The Lock Screen text for the rest after logging `setNumber` of card `exerciseInstanceId`.
 *
 * The next set is the first unlogged set on the same card, else the first unlogged set on a
 * later card. `exercises` may still show the just-logged set as unlogged, so it's skipped
 * explicitly. `weightLabel` turns a kg value into "80 kg" / "176.4 lbs" for that exercise.
 */
export function buildRestInfo(
  exercises: WorkoutExercise[],
  exerciseInstanceId: string,
  setNumber: number,
  previousSets: Map<string, PreviousSet[]>,
  weightLabel: (weightKg: number, exercise: WorkoutExercise) => string
): RestActivityInfo {
  const isOpen = (ex: WorkoutExercise, n: number, completed: boolean) =>
    !completed && !(ex.id === exerciseInstanceId && n === setNumber);

  const index = exercises.findIndex(ex => ex.id === exerciseInstanceId);
  const ordered = index >= 0 ? [...exercises.slice(index), ...exercises.slice(0, index)] : [];

  for (const ex of ordered) {
    const at = ex.sets.findIndex(s => isOpen(ex, s.setNumber, s.completed));
    const set = ex.sets[at];
    if (!set) continue;
    const sameCard = ex.id === exerciseInstanceId;
    const previous = matchPreviousSets(ex.sets, previousSets.get(ex.exerciseId))[at];
    // Warm-ups are "warm-up"; working sets count among working sets ("set 2 of 3")
    const working = ex.sets.filter(s => !s.isWarmup).length;
    const label = set.isWarmup ? 'warm-up' : `set ${setLabels(ex.sets)[at]} of ${working}`;
    return {
      next: `Next: ${ex.name}, ${label}`,
      lastTime: previous ? `Last time ${weightLabel(previous.weight, ex)} × ${previous.reps}` : null,
      overText: sameCard ? (set.isWarmup ? 'Time for your warm-up' : `Time for set ${setLabels(ex.sets)[at]}`) : `Time for ${ex.name}`,
    };
  }

  return { next: 'All sets logged', lastTime: null, overText: 'Finish when you’re ready' };
}
