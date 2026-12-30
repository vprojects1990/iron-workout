import type { ExerciseSettings, WorkoutExercise } from '@/types';
import type { ExerciseInfo } from './restoreExercises';

/** Exercises swapped in this workout: the template's exercise id → the one done instead. */
export type ExerciseSwaps = Record<string, string>;

export type ReplacementExercise = { exerciseId: string; name: string; equipment: string };

export type ReplacePlan =
  | { ok: true; exercises: WorkoutExercise[]; from: string; to: string }
  | { ok: false; reason: 'not-found' | 'has-logged-sets' | 'already-present' | 'same-exercise' };

/**
 * Swap one exercise card for another in the same slot, before any of its sets are logged.
 * The card keeps its number of sets (all empty) and takes the new exercise's settings.
 */
export function planExerciseReplace(
  exercises: readonly WorkoutExercise[],
  instanceId: string,
  replacement: ReplacementExercise,
  settings: ExerciseSettings,
  stamp: number = Date.now()
): ReplacePlan {
  const index = exercises.findIndex(e => e.id === instanceId);
  const current = exercises[index];
  if (!current) return { ok: false, reason: 'not-found' };
  if (current.sets.some(s => s.completed)) return { ok: false, reason: 'has-logged-sets' };
  if (current.exerciseId === replacement.exerciseId) return { ok: false, reason: 'same-exercise' };
  if (exercises.some(e => e.exerciseId === replacement.exerciseId)) return { ok: false, reason: 'already-present' };

  const swapped: WorkoutExercise = {
    id: `${replacement.exerciseId}-${stamp}`,
    exerciseId: replacement.exerciseId,
    name: replacement.name,
    equipment: replacement.equipment,
    sets: current.sets.map((s, i) => ({
      id: `pending-${stamp}-${replacement.exerciseId}-${i + 1}`,
      setNumber: i + 1,
      reps: null,
      weight: null,
      completed: false,
      dbSynced: false,
      // Warm-up rows stay warm-ups for the new lift
      isWarmup: s.isWarmup ?? false,
      rir: null,
    })),
    settings,
  };
  const next = [...exercises];
  next[index] = swapped;
  return { ok: true, exercises: next, from: current.exerciseId, to: replacement.exerciseId };
}

export function originalLift(swaps: ExerciseSwaps, current: string) {
  return Object.keys(swaps).find(key => swaps[key] === current) ?? current;
}

/**
 * Record a swap from → to. Keys stay the template's original exercise, so A→B then B→C is
 * stored as A→C, and swapping back to A removes the entry.
 */
export function applySwap(swaps: ExerciseSwaps, from: string, to: string): ExerciseSwaps {
  const origin = originalLift(swaps, from);
  const next = { ...swaps };
  // A crafted backup could name an exercise "__proto__": assigning it would be silently dropped
  if (origin === '__proto__' || to === '__proto__') return next;
  // One card per exercise: no other slot may still point at the exercise swapped in
  for (const k of Object.keys(next)) if (k !== origin && next[k] === to) delete next[k];
  if (origin === to) delete next[origin];
  else next[origin] = to;
  return next;
}

/** Forget swaps into an exercise that was removed from the workout, so a restart can't bring it back in the wrong slot. */
export function dropSwapsTo(swaps: ExerciseSwaps, exerciseId: string): ExerciseSwaps {
  const next = { ...swaps };
  for (const k of Object.keys(next)) if (next[k] === exerciseId) delete next[k];
  return next;
}

/** Parse the stored column; anything malformed is treated as no swaps. */
export function parseSwaps(raw: string | null | undefined): ExerciseSwaps {
  if (!raw) return {};
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    const swaps: ExerciseSwaps = {};
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'string' && k !== '__proto__') swaps[k] = v;
    }
    return swaps;
  } catch {
    return {};
  }
}

/**
 * Put the swapped-in exercises into their template slots. A replacement that no longer exists,
 * or that would give the workout a second card of an exercise, keeps the original.
 */
export function applySwapsToTemplate(
  templateExercises: readonly ExerciseInfo[],
  swaps: ExerciseSwaps,
  replacements: readonly ExerciseInfo[]
): ExerciseInfo[] {
  const swapOf = (id: string) => (Object.prototype.hasOwnProperty.call(swaps, id) ? swaps[id] : undefined);
  // Template exercises that stay put: a swap into one of them would duplicate its card
  const taken = new Set(templateExercises.filter(ex => !swapOf(ex.exerciseId)).map(ex => ex.exerciseId));
  return templateExercises.map(ex => {
    const to = swapOf(ex.exerciseId);
    const info = to && !taken.has(to) ? replacements.find(r => r.exerciseId === to) : undefined;
    if (!info) return ex;
    taken.add(info.exerciseId);
    return { ...info, targetSets: ex.targetSets };
  });
}
