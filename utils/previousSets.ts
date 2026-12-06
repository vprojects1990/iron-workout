import type { PreviousSet } from '@/db/queries';

/**
 * Line up this workout's sets with last time's: warm-ups with warm-ups and working sets with
 * working sets, each in order. So adding a warm-up today never shifts the working sets'
 * "last time" values, and a warm-up never shows a working set's weight.
 */
export function matchPreviousSets(
  sets: readonly { isWarmup?: boolean }[],
  previous: readonly PreviousSet[] | undefined
): (PreviousSet | undefined)[] {
  if (!previous || previous.length === 0) return sets.map(() => undefined);
  const warm = previous.filter(p => p.isWarmup);
  const work = previous.filter(p => !p.isWarmup);
  let w = 0;
  let k = 0;
  return sets.map(s => (s.isWarmup ? warm[w++] : work[k++]));
}

/** What each set row shows: "W" for a warm-up, else its number among the working sets. */
export function setLabels(sets: readonly { isWarmup?: boolean }[]): string[] {
  let n = 0;
  return sets.map(s => (s.isWarmup ? 'W' : String(++n)));
}
