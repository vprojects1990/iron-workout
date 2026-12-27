import { monthsBefore } from './dates';
import { bestsOf, beats, e1rm, type Bests } from '@/utils/records';

/** One logged set with its session, as read from the database (weights in kg). */
export type HistoryRow = {
  sessionId: string;
  completedAt: Date;
  templateName: string;
  setNumber: number;
  weight: number;
  reps: number;
};

export type HistorySession = {
  sessionId: string;
  completedAt: Date;
  templateName: string;
  sets: { weight: number; reps: number }[];
  /** Heaviest weight this session (kg). */
  heaviest: number;
  /** Best estimated 1RM this session (kg), or null when no set could be estimated. */
  bestE1rm: number | null;
  /** This session set a record against every earlier session (never true for the first). */
  isPR: boolean;
};

/**
 * Group an exercise's sets into sessions, oldest first, with running PR flags.
 * Uses the same PR rule as the live celebration and the History tag (utils/records.ts).
 */
export function buildExerciseHistory(rows: readonly HistoryRow[]): HistorySession[] {
  const sorted = [...rows].sort(
    (a, b) =>
      a.completedAt.getTime() - b.completedAt.getTime() ||
      // completedAt is stored in whole seconds; session ids start with a creation timestamp
      a.sessionId.localeCompare(b.sessionId) ||
      a.setNumber - b.setNumber
  );

  const sessions: HistorySession[] = [];
  const byId = new Map<string, HistorySession>();
  for (const r of sorted) {
    let s = byId.get(r.sessionId);
    if (!s) {
      s = { sessionId: r.sessionId, completedAt: r.completedAt, templateName: r.templateName, sets: [], heaviest: 0, bestE1rm: null, isPR: false };
      byId.set(r.sessionId, s);
      sessions.push(s);
    }
    s.sets.push({ weight: r.weight, reps: r.reps });
    s.heaviest = Math.max(s.heaviest, r.weight);
    const est = e1rm(r.weight, r.reps);
    if (est !== null) s.bestE1rm = Math.max(s.bestE1rm ?? 0, est);
  }

  let running: Bests | null = null;
  for (const s of sessions) {
    const bests = bestsOf(s.sets);
    if (!bests) continue;
    s.isPR = running !== null && beats(bests, running) !== null;
    running = running
      ? { maxWeight: Math.max(running.maxWeight, bests.maxWeight), maxE1rm: Math.max(running.maxE1rm, bests.maxE1rm) }
      : bests;
  }
  return sessions;
}

/** "80 × 8, 80 × 8, 77.5 × 10" with weights already converted for display. */
export function formatSets(sets: readonly { weight: number; reps: number }[], toDisplay: (kg: number) => number): string {
  return sets
    .map(s => {
      const w = toDisplay(s.weight);
      return w > 0 ? `${Number.isInteger(w) ? w : w.toFixed(1)} × ${s.reps}` : `${s.reps} reps`;
    })
    .join(', ');
}

/**
 * The chart's window: the items completed in the `months` before `now` (inclusive of the cutoff),
 * plus whether older ones were left out. Each item keeps whatever it carries (an all-time PR flag
 * stays set even when the session it beat is outside the window).
 */
export function chartWindow<T extends { s: { completedAt: Date } }>(
  items: readonly T[],
  now: Date,
  months: number
): { inWindow: T[]; hasOlder: boolean } {
  const since = monthsBefore(now, months);
  const inWindow = items.filter(i => i.s.completedAt >= since);
  return { inWindow, hasOlder: inWindow.length < items.length };
}

/** Working sets only, in kg before display conversion. */
export function sessionVolume(session: Pick<HistorySession, 'sets'>): number {
  return session.sets.reduce((sum, set) => sum + set.weight * set.reps, 0);
}

export type StrengthMetric = 'heaviest' | 'e1rm' | 'volume';

// Calculate records before filtering. The first eligible result is a baseline.
export function strengthSeries(history: readonly HistorySession[], metric: StrengthMetric, months: number, now: Date) {
  let best = 0;
  const series = history.flatMap(s => {
    const value = metric === 'volume' ? sessionVolume(s) : metric === 'e1rm' ? s.bestE1rm : s.heaviest;
    if (!value || value <= 0) return [];
    const highlight = best > 0 && beats({maxWeight:value,maxE1rm:0}, {maxWeight:best,maxE1rm:0}) !== null;
    best = Math.max(best, value);
    return [{s,value,highlight}];
  });
  return months ? chartWindow(series, now, months) : {inWindow:series,hasOlder:false};
}
