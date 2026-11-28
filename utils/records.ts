/**
 * Personal-record maths. Pure, no database. Weights are in kg (the storage unit).
 *
 * A PR is a new heaviest weight, or a new best estimated 1-rep max (Epley), for an exercise.
 */

export type SetLike = { weight: number; reps: number };
export type Bests = { maxWeight: number; maxE1rm: number };
export type PRKind = 'weight' | 'e1rm';

/** Above this many reps Epley overestimates, so those sets don't count toward e1RM. */
export const E1RM_MAX_REPS = 12;

// Ignore rounding noise, including the same load logged once in kg and once in lbs
// (100 kg vs 220.5 lb = 100.018 kg). Still under the smallest plate step.
const EPSILON = 0.1;

/** Epley estimated 1-rep max: w × (1 + reps/30). One rep is the weight itself. */
export function e1rm(weight: number, reps: number): number | null {
  if (!(weight > 0) || !Number.isInteger(reps) || reps < 1 || reps > E1RM_MAX_REPS) return null;
  if (reps === 1) return weight;
  return weight * (1 + reps / 30);
}

/** Best weight and best e1RM across these sets, or null when none has a weight. */
export function bestsOf(sets: readonly SetLike[]): Bests | null {
  let maxWeight = 0;
  let maxE1rm = 0;
  for (const s of sets) {
    if (!(s.weight > 0)) continue;
    maxWeight = Math.max(maxWeight, s.weight);
    maxE1rm = Math.max(maxE1rm, e1rm(s.weight, s.reps) ?? 0);
  }
  return maxWeight > 0 ? { maxWeight, maxE1rm } : null;
}

/** Which record (if any) `bests` beats compared with `baseline`. Weight wins over e1RM. */
export function beats(bests: Bests, baseline: Bests): PRKind | null {
  if (bests.maxWeight > baseline.maxWeight + EPSILON) return 'weight';
  // With no earlier set that could be estimated (all over 12 reps) there's no e1RM to beat
  if (baseline.maxE1rm > 0 && bests.maxE1rm > baseline.maxE1rm + EPSILON) return 'e1rm';
  return null;
}

/**
 * Whether completing `set` is a PR worth celebrating.
 * - `previous`: bests from earlier completed workouts. With no history there's nothing to beat,
 *   so a first-ever session never celebrates.
 * - `sessionSoFar`: this workout's sets of the exercise before this one. If they already beat
 *   `previous`, the PR was celebrated then: one celebration per exercise per workout, and it
 *   survives an app restart because it's derived from the logged sets.
 */
export function detectPR(set: SetLike, previous: Bests | null, sessionSoFar: readonly SetLike[]): PRKind | null {
  if (!previous || !(set.weight > 0)) return null;
  const before = bestsOf(sessionSoFar);
  if (before && beats(before, previous)) return null;
  const now = bestsOf([set]);
  return now ? beats(now, previous) : null;
}

/** Round for display: weights to 0.5, estimates to 0.5. */
export function roundHalf(n: number): number {
  return Math.round(n * 2) / 2;
}
