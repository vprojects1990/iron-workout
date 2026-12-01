import type { ActiveSetData } from '@/types';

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
