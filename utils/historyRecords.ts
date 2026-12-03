import { bestsOf, beats, detectPR, type Bests } from './records';
import { stripDayPrefix } from './nextWorkout';

type Log = { sessionId: string; exerciseId: string; weight: number; reps: number };

/**
 * How many exercises set a PR in each completed session, the same rule as History's PR tags:
 * the session's best weight or e1RM beats the bests from every session started before it, and
 * an exercise's first session never counts. One pass, oldest session first.
 */
export function countPRsBySession(
  sessions: readonly { id: string; startedAt: Date }[],
  logs: readonly Log[]
): Map<string, number> {
  const bySession = new Map<string, Map<string, Log[]>>();
  for (const l of logs) {
    let ex = bySession.get(l.sessionId);
    if (!ex) bySession.set(l.sessionId, (ex = new Map()));
    const list = ex.get(l.exerciseId);
    if (list) list.push(l);
    else ex.set(l.exerciseId, [l]);
  }

  const running = new Map<string, Bests>();
  const counts = new Map<string, number>();
  const ordered = [...sessions].sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  // Bests only count from sessions started strictly earlier (as fetchPreviousBests' "before"),
  // so updates wait until the start time moves on
  let pending: [string, Bests][] = [];
  let pendingAt: number | null = null;
  const merge = (id: string, b: Bests) => {
    const prev = running.get(id);
    running.set(id, prev ? { maxWeight: Math.max(prev.maxWeight, b.maxWeight), maxE1rm: Math.max(prev.maxE1rm, b.maxE1rm) } : b);
  };
  for (const s of ordered) {
    const at = s.startedAt.getTime();
    if (pendingAt !== null && at !== pendingAt) {
      for (const [id, b] of pending) merge(id, b);
      pending = [];
    }
    pendingAt = at;
    let count = 0;
    for (const [exerciseId, sets] of bySession.get(s.id) ?? []) {
      const bests = bestsOf(sets);
      if (!bests) continue;
      const previous = running.get(exerciseId);
      if (previous && beats(bests, previous)) count++;
      pending.push([exerciseId, bests]);
    }
    counts.set(s.id, count);
  }
  return counts;
}

/**
 * Which set of an exercise was the PR: the first one that beat the earlier bests, as the live
 * celebration decided while training. At most one per exercise; none without earlier history.
 */
export function prSetFlags(sets: readonly { weight: number; reps: number }[], previous: Bests | null): boolean[] {
  let found = false;
  return sets.map((set, i) => {
    if (found) return false;
    found = detectPR(set, previous, sets.slice(0, i)) !== null;
    return found;
  });
}

/**
 * The workout History filters by: "Thursday - Upper B" → "upper b". Lowercase, so "Upper" and
 * "upper" are one workout; use workoutFilterOptions for the label to show.
 */
export function workoutKey(templateName: string): string {
  return stripDayPrefix(templateName).trim().toLowerCase();
}

/**
 * Filter chips: each workout in the history once ({ key, label }, the label as it was first
 * seen, newest first), A to Z so Upper sits before Upper B.
 */
export function workoutFilterOptions(history: readonly { templateName: string }[]): { key: string; label: string }[] {
  const byKey = new Map<string, string>();
  for (const h of history) {
    const key = workoutKey(h.templateName);
    if (!byKey.has(key)) byKey.set(key, stripDayPrefix(h.templateName).trim());
  }
  return [...byKey]
    .map(([key, label]) => ({ key, label }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: 'base', numeric: true }));
}
