/** Where the inline rest timer sits: under a specific set of a specific exercise card. */
export type RestAnchor = { exerciseInstanceId: string; setNumber: number };

type ExerciseLike = { id: string; sets: readonly { id: string; setNumber: number; completed: boolean }[] };

/** Completed set ids start with a creation timestamp: "set-<ms>-…". */
function completedAt(id: string): number {
  const m = /^set-(\d+)/.exec(id);
  return m ? Number(m[1]) : 0;
}

/**
 * The anchor to show the timer under. Uses the remembered one while that set is still a
 * completed set on screen; otherwise (e.g. the workout screen was closed and reopened during
 * rest) falls back to the most recently completed set, so a running timer is never invisible.
 */
export function resolveRestAnchor(exercises: readonly ExerciseLike[], anchor: RestAnchor | null): RestAnchor | null {
  if (anchor) {
    const ex = exercises.find(e => e.id === anchor.exerciseInstanceId);
    if (ex?.sets.some(s => s.setNumber === anchor.setNumber && s.completed)) return anchor;
  }
  let best: { anchor: RestAnchor; at: number } | null = null;
  for (const ex of exercises) {
    for (const s of ex.sets) {
      if (!s.completed) continue;
      const at = completedAt(s.id);
      if (!best || at > best.at) best = { anchor: { exerciseInstanceId: ex.id, setNumber: s.setNumber }, at };
    }
  }
  return best?.anchor ?? null;
}
