/** Rest times offered per exercise and as the default (seconds). */
export const REST_OPTIONS = [60, 90, 120, 180] as const;

export const WEIGHT_UNITS = ['kg', 'lbs'] as const;

/**
 * How hard a set was, as reps left in reserve (RIR). One tap after a set; optional.
 * 3 means 3 or more left.
 */
export const EFFORT_OPTIONS = [
  { rir: 3, label: 'Easy', spoken: 'Easy, 3 or more reps left' },
  { rir: 2, label: '2 left', spoken: '2 reps left' },
  { rir: 1, label: '1 left', spoken: '1 rep left' },
  { rir: 0, label: 'Max', spoken: 'Max, no reps left' },
] as const;

/** "1 left", or null when not rated. */
export function effortLabel(rir: number | null | undefined): string | null {
  return EFFORT_OPTIONS.find(o => o.rir === rir)?.label ?? null;
}
