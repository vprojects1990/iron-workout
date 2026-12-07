import type { ActiveSetData } from '@/types';
import type { SetLog } from '@/db/schema';

export type SetRemoval = {
  /** The exercise's sets after removal, renumbered 1..n. */
  sets: ActiveSetData[];
  /** The saved row to delete, when the removed set was logged. */
  deleteId: string | null;
  /** Saved rows of this card whose set number changed, so the database matches the screen. */
  renumber: { id: string; setNumber: number }[];
};

/**
 * Remove one set from an exercise in a workout in progress. Returns null when nothing should
 * change: the set isn't there, or it's the exercise's only set (every exercise keeps one).
 * Renumbering is by row id, so it touches only this card's logged sets (the same exercise can
 * be on two cards), and it covers logged sets below a deleted unlogged one too.
 */
export function planSetRemoval(sets: readonly ActiveSetData[], setNumber: number): SetRemoval | null {
  if (sets.length <= 1) return null;
  const target = sets.find(s => s.setNumber === setNumber);
  if (!target) return null;
  const remaining = sets.filter(s => s !== target).map((s, idx) => ({ ...s, setNumber: idx + 1 }));
  const before = new Map(sets.map(s => [s.id, s.setNumber]));
  return {
    sets: remaining,
    deleteId: target.completed ? target.id : null,
    renumber: remaining
      .filter(s => s.completed && before.get(s.id) !== s.setNumber)
      .map(s => ({ id: s.id, setNumber: s.setNumber })),
  };
}

/**
 * The renumbering that undoes a removal: each moved row gets back the number it had in `before`
 * (the card's sets before the removal). Rows not found keep the number given.
 */
export function renumberBack(
  before: readonly ActiveSetData[],
  renumber: readonly { id: string; setNumber: number }[]
): { id: string; setNumber: number }[] {
  const old = new Map(before.map(s => [s.id, s.setNumber]));
  return renumber.map(r => ({ id: r.id, setNumber: old.get(r.id) ?? r.setNumber }));
}

/** What Undo needs to put a removed set back (returned by removeSet; opaque to screens). */
export type RemovedSet = {
  sessionId: string;
  exerciseInstanceId: string;
  /** The card's sets before and after the removal. */
  before: ActiveSetData[];
  after: ActiveSetData[];
  /** The deleted row as saved, or null when the set wasn't logged. */
  row: SetLog | null;
  /** The moved rows' old numbers. */
  renumberBack: { id: string; setNumber: number }[];
};

/**
 * Whether an Undo can apply: only onto the exact state the removal left (the card's sets array
 * is the same one), so anything done to that card since wins. 'ended' when the workout is over
 * or the card is gone.
 */
export function checkRestore(
  workout: { sessionId: string; exercises: readonly { id: string; sets: ActiveSetData[] }[] } | null,
  removed: RemovedSet
): 'ok' | 'changed' | 'ended' {
  if (!workout || workout.sessionId !== removed.sessionId) return 'ended';
  const exercise = workout.exercises.find(e => e.id === removed.exerciseInstanceId);
  if (!exercise) return 'ended';
  return exercise.sets === removed.after ? 'ok' : 'changed';
}
