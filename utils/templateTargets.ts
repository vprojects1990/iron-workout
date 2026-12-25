/** Sets and rep-range targets for an exercise in a template. Pure helpers, no database. */

export type TemplateTargets = {
  restSeconds?: number | null;
  targetSets: number | null;
  targetRepMin: number | null;
  targetRepMax: number | null;
};

/** What a newly added exercise starts with (owner decision: 3 × 8–12). */
export const DEFAULT_TARGETS: Readonly<{ targetSets: number; targetRepMin: number; targetRepMax: number }> = {
  targetSets: 3,
  targetRepMin: 8,
  targetRepMax: 12,
};

export const TARGET_LIMITS = { setsMin: 1, setsMax: 10, repsMin: 1, repsMax: 30 } as const;

export function hasTargets(t: TemplateTargets): boolean {
  return t.targetSets != null || t.targetRepMin != null || t.targetRepMax != null;
}

/** "3 × 8–12", "5 × 5", "4 sets", "8–12 reps", or "Set targets". */
export function formatTargets(t: TemplateTargets): string {
  const reps =
    t.targetRepMin != null && t.targetRepMax != null
      ? t.targetRepMin === t.targetRepMax
        ? `${t.targetRepMin}`
        : `${t.targetRepMin}–${t.targetRepMax}`
      : t.targetRepMax != null
        ? `${t.targetRepMax}`
        : t.targetRepMin != null
          ? `${t.targetRepMin}`
          : null;
  if (t.targetSets != null && reps) return `${t.targetSets} × ${reps}`;
  if (t.targetSets != null) return `${t.targetSets} ${t.targetSets === 1 ? 'set' : 'sets'}`;
  if (reps) return `${reps} reps`;
  return 'Set targets';
}

const inRange = (n: number, min: number, max: number) => Number.isInteger(n) && n >= min && n <= max;

/** Returns a message for the first problem, or null when the targets are valid. */
export function validateTargets(t: { targetSets: number; targetRepMin: number; targetRepMax: number }): string | null {
  if (!inRange(t.targetSets, TARGET_LIMITS.setsMin, TARGET_LIMITS.setsMax)) {
    return `Sets must be ${TARGET_LIMITS.setsMin}–${TARGET_LIMITS.setsMax}`;
  }
  if (
    !inRange(t.targetRepMin, TARGET_LIMITS.repsMin, TARGET_LIMITS.repsMax) ||
    !inRange(t.targetRepMax, TARGET_LIMITS.repsMin, TARGET_LIMITS.repsMax)
  ) {
    return `Reps must be ${TARGET_LIMITS.repsMin}–${TARGET_LIMITS.repsMax}`;
  }
  if (t.targetRepMin > t.targetRepMax) return 'Minimum reps can’t be more than maximum';
  return null;
}

/** How many sets a workout opens with: the template target, else last session's count, else one. */
export function startingSetCount(targetSets: number | null | undefined, lastSessionCount: number): number {
  // Clamped: an old or hand-edited backup can hold up to 100 target sets
  if (targetSets != null && targetSets > 0) return Math.min(targetSets, TARGET_LIMITS.setsMax);
  return Math.max(1, lastSessionCount);
}

/** Most warm-up rows a workout opens with (a backup could hold any number). */
export const MAX_STARTING_WARMUPS = 5;

/**
 * The rows a card opens with, from last time's sets: last time's warm-ups (at most 5) first,
 * then the working sets (the template target, else last time's working count, else one).
 * Shared by starting a workout and restoring one after a restart.
 */
export function startingRows(
  targetSets: number | null | undefined,
  previous: readonly { isWarmup?: boolean }[]
): { warmups: number; working: number } {
  const lastWarmups = previous.filter(p => p.isWarmup).length;
  return {
    warmups: Math.min(lastWarmups, MAX_STARTING_WARMUPS),
    working: startingSetCount(targetSets, previous.length - lastWarmups),
  };
}

/** The rows `replaceTemplateExercises` saves: order comes from the array, targets travel with each row. */
export function toSaveRows<T extends { exerciseId: string } & TemplateTargets>(
  exercises: readonly T[]
): Array<{ exerciseId: string } & TemplateTargets> {
  return exercises.map(ex => ({
    exerciseId: ex.exerciseId,
    ...(ex.restSeconds != null ? { restSeconds: ex.restSeconds } : {}),
    targetSets: ex.targetSets,
    targetRepMin: ex.targetRepMin,
    targetRepMax: ex.targetRepMax,
  }));
}
