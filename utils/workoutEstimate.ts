/** What a workout is likely to take, from the last times it was done. */
export type WorkoutEstimate = { sets: number | null; minutes: number | null };

/**
 * The typical length of a workout in minutes: the median of its recent durations (seconds),
 * rounded to the nearest 5 and at least 5. Null with no history.
 */
export function estimateMinutes(durations: readonly number[]): number | null {
  const valid = durations.filter(d => Number.isFinite(d) && d > 0).sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  const median = valid.length % 2 ? valid[mid]! : (valid[mid - 1]! + valid[mid]!) / 2;
  return Math.max(5, Math.round(median / 60 / 5) * 5);
}

/** "6 exercises · 18 sets · about 55 min", leaving out what isn't known. */
export function describeWorkoutSize(exerciseCount: number, estimate: WorkoutEstimate | null): string {
  const parts = [`${exerciseCount} ${exerciseCount === 1 ? 'exercise' : 'exercises'}`];
  if (estimate?.sets) parts.push(`${estimate.sets} ${estimate.sets === 1 ? 'set' : 'sets'}`);
  if (estimate?.minutes) parts.push(`about ${estimate.minutes} min`);
  return parts.join(' · ');
}
