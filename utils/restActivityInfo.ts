import type { WorkoutExercise } from '@/types/workout';
import type { RestActivityInfo } from '@/utils/restActivity';

type PreviousSet = { weight: number; reps: number };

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
  const ordered = index >= 0 ? exercises.slice(index) : [];

  for (const ex of ordered) {
    const set = ex.sets.find(s => isOpen(ex, s.setNumber, s.completed));
    if (!set) continue;
    const sameCard = ex.id === exerciseInstanceId;
    const previous = previousSets.get(ex.exerciseId)?.[set.setNumber - 1];
    return {
      next: `Next: ${ex.name}, set ${set.setNumber} of ${ex.sets.length}`,
      lastTime: previous ? `Last time ${weightLabel(previous.weight, ex)} × ${previous.reps}` : null,
      overText: sameCard ? `Time for set ${set.setNumber}` : `Time for ${ex.name}`,
    };
  }

  return { next: 'All sets logged', lastTime: null, overText: 'Finish when you’re ready' };
}
