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

/**
 * Where the timer belongs after a set is deleted. The anchor is keyed by set number, and the
 * sets below a deleted one move up, so: deleting the anchor's own set ends that rest (null);
 * deleting an earlier set of the same exercise moves the anchor up one; anything else leaves it.
 */
export function adjustAnchorAfterSetDelete(
  anchor: RestAnchor | null,
  exerciseInstanceId: string,
  deletedSetNumber: number
): RestAnchor | null {
  if (!anchor || anchor.exerciseInstanceId !== exerciseInstanceId) return anchor;
  if (anchor.setNumber === deletedSetNumber) return null;
  if (deletedSetNumber < anchor.setNumber) return { ...anchor, setNumber: anchor.setNumber - 1 };
  return anchor;
}

/**
 * Where the timer goes when a set delete is undone: back to `saved` if it is still where the
 * delete moved it (`moved`). If anything has re-anchored it since (a set logged), that wins.
 */
export function anchorAfterUndo(
  current: RestAnchor | null,
  moved: RestAnchor | null,
  saved: RestAnchor | null
): RestAnchor | null {
  return current === moved ? saved : current;
}
