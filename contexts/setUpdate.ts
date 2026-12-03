import type { ActiveSetData } from '@/types';

export type SetUpdatePlan = {
  /** The card's sets with the corrected values. */
  sets: ActiveSetData[];
  /** The database row to update. */
  id: string;
  /** The values to save (weight in kg) and the ones they replace, to put back on failure. */
  reps: number;
  weight: number;
  previous: { reps: number | null; weight: number | null };
};

const MAX_WEIGHT_KG = 1000;
const MAX_REPS = 999;

/**
 * Plan a correction to a logged set. `weight` is kg, or null to keep the stored weight.
 * Returns null when there's nothing to do: the set isn't there, isn't logged, is still being
 * saved (no row to update yet), the values are unchanged, or they're out of range (the screen
 * validates too; this guards any other caller).
 */
export function planSetUpdate(
  sets: readonly ActiveSetData[],
  setNumber: number,
  reps: number,
  weight: number | null
): SetUpdatePlan | null {
  const target = sets.find(s => s.setNumber === setNumber);
  if (!target || !target.completed || !target.dbSynced || target.weight === null) return null;
  const newWeight = weight ?? target.weight;
  if (!Number.isInteger(reps) || reps <= 0 || reps > MAX_REPS) return null;
  if (!Number.isFinite(newWeight) || newWeight < 0 || newWeight > MAX_WEIGHT_KG) return null;
  if (target.reps === reps && target.weight === newWeight) return null;
  return {
    id: target.id,
    reps,
    weight: newWeight,
    previous: { reps: target.reps, weight: target.weight },
    sets: sets.map(s => (s === target ? { ...s, reps, weight: newWeight } : s)),
  };
}
