/**
 * What the active workout and its Workout Logged screen show about the session: progress through
 * the working sets, records set, and volume against last time. Pure, no database. Weights in kg.
 */
import { bestsOf, beats, type Bests, type PRKind, type SetLike } from './records';
import type { PreviousSet } from '@/db/queries';

type SetRow = { completed: boolean; isWarmup?: boolean | null; weight: number | null; reps: number | null };
type ExerciseRow = { exerciseId: string; name: string; sets: readonly SetRow[] };

/** Working sets logged and planned (warm-ups never count, the same rule as the summary). */
export function workingSetProgress(exercises: readonly ExerciseRow[]): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const ex of exercises) {
    for (const s of ex.sets) {
      if (s.isWarmup) continue;
      total += 1;
      if (s.completed) done += 1;
    }
  }
  return { done, total };
}

/** Logged working sets with a weight and reps, as SetLike. */
function loggedWorking(sets: readonly SetRow[]): SetLike[] {
  return sets
    .filter(s => s.completed && !s.isWarmup && s.weight !== null && s.reps !== null)
    .map(s => ({ weight: s.weight as number, reps: s.reps as number }));
}

export type SessionRecord = {
  previousKg?: number;
  exerciseId: string;
  exerciseName: string;
  kind: PRKind;
  /** kg: the new heaviest weight, or the new best estimated 1-rep max. */
  valueKg: number;
};

/**
 * The records this workout set, one per exercise (an exercise on two cards counts once), in
 * workout order. Derived from the logged sets, so a corrected or deleted set is reflected.
 * An exercise with no earlier history sets no record, the same as the live celebration.
 */
export function sessionRecords(exercises: readonly ExerciseRow[], previousBests: Map<string, Bests> | null): SessionRecord[] {
  if (!previousBests) return [];
  const byExercise = new Map<string, { name: string; sets: SetLike[] }>();
  for (const ex of exercises) {
    const entry = byExercise.get(ex.exerciseId) ?? { name: ex.name, sets: [] };
    entry.sets.push(...loggedWorking(ex.sets));
    byExercise.set(ex.exerciseId, entry);
  }
  const out: SessionRecord[] = [];
  for (const [exerciseId, { name, sets }] of byExercise) {
    const previous = previousBests.get(exerciseId);
    const now = bestsOf(sets);
    if (!previous || !now) continue;
    const kind = beats(now, previous);
    if (!kind) continue;
    out.push({ exerciseId, exerciseName: name, kind, valueKg: kind === 'weight' ? now.maxWeight : now.maxE1rm });
  }
  return out;
}

/** Working volume (kg × reps) of these sets. */
function volume(sets: readonly SetLike[]): number {
  return sets.reduce((sum, s) => sum + (s.weight > 0 ? s.weight * s.reps : 0), 0);
}

export type VolumeComparison = { currentKg: number; previousKg: number; deltaKg: number; exercises: number };

/**
 * This workout's working volume against the last time you did the same lifts, counting only the
 * lifts that have both a logged weighted set now and a last session to compare with. Null when
 * nothing compares (a first workout, or only bodyweight lifts).
 */
export function volumeComparison(
  exercises: readonly ExerciseRow[],
  previousSets: Map<string, PreviousSet[]>
): VolumeComparison | null {
  const current = new Map<string, SetLike[]>();
  for (const ex of exercises) {
    const list = current.get(ex.exerciseId) ?? [];
    list.push(...loggedWorking(ex.sets));
    current.set(ex.exerciseId, list);
  }
  let currentKg = 0;
  let previousKg = 0;
  let count = 0;
  for (const [exerciseId, sets] of current) {
    const now = volume(sets);
    const before = volume((previousSets.get(exerciseId) ?? []).filter(s => !s.isWarmup));
    if (now <= 0 || before <= 0) continue;
    currentKg += now;
    previousKg += before;
    count += 1;
  }
  if (count === 0) return null;
  return { currentKg, previousKg, deltaKg: currentKg - previousKg, exercises: count };
}
