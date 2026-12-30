/**
 * Personal-record maths. Pure, no database. Weights are in kg (the storage unit).
 *
 * A PR is a new heaviest weight for an exercise.
 */

export type SetLike = { weight: number; reps: number };
export type Bests = { maxWeight: number };
export type PRKind = 'weight';


// Ignore rounding noise, including the same load logged once in kg and once in lbs
// (100 kg vs 220.5 lb = 100.018 kg). Still under the smallest plate step.
const EPSILON = 0.1;

export function bestsOf(sets: readonly SetLike[]): Bests | null {
  let maxWeight = 0;
  for (const s of sets) {
    if (!(s.weight > 0)) continue;
    maxWeight = Math.max(maxWeight, s.weight);
  }
  return maxWeight > 0 ? { maxWeight } : null;
}

/** Which record (if any) `bests` beats compared with `baseline`. */
export function beats(bests: Bests, baseline: Bests): PRKind | null {
  if (bests.maxWeight > baseline.maxWeight + EPSILON) return 'weight';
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

/** Round for display: weights to 0.5. */
export function roundHalf(n: number): number {
  return Math.round(n * 2) / 2;
}
