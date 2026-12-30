import {activeGym,nextLoad,gearChoice,newGym,calculatePlates,convertLoad} from './equipment';
import {getPreferences} from './personalisation';
import { workoutKey } from './historyRecords';

/**
 * The one progression rule (double progression), shared by the status hook, the Workout tab's
 * Next up, the workout screen's suggestion and Insights' body-part view.
 *
 * - Working sets: not warm-ups, with reps. The working weight is the heaviest of them.
 * - A session is compared with the lift's previous session on the same workout day, or, when
 *   there isn't one, its previous session on any day.
 * - Ready to add weight: every working set at the working weight reached the top of the range.
 * - Progressing: heavier; or more reps at the same weight; or the same reps rated easier.
 * - Stalled: 3+ sessions in a row at the same weight without progressing.
 * - Holding: anything else (a single lighter or lower-rep session isn't a stall).
 */

/** Weights within this are the same (a weight logged in lbs is stored to 3 decimals of kg). */
export const SAME_WEIGHT_KG = 0.1;
/** Top of the rep range when a lift has no target. */
export const DEFAULT_REP_MAX = 12;
/** Sessions in a row at one weight, without progress, before a lift counts as stalled. */
export const STALL_SESSIONS = 3;

export type ProgressStatus = 'progressing' | 'maintaining' | 'stalled';

export type ProgSet = {
  sessionId: string;
  setNumber: number;
  /** kg */
  weight: number;
  reps: number;
  completedAt: Date;
  templateName: string;
  rir?: number | null;
  isWarmup?: boolean;
};

export type SessionWork = {
  sessionId: string;
  completedAt: Date;
  templateName: string;
  /** Workout day ("upper a"), from the session's name. */
  day: string;
  /** Heaviest working set (kg). */
  weight: number;
  /** Reps of each working set at that weight, in set order. */
  reps: number[];
  totalReps: number;
  /** Mean reps in reserve at the working weight, only when every one of those sets was rated. */
  avgRir: number | null;
  /** A failed set (0 reps) at the working weight: the top of the range wasn't reached on every set. */
  failedAtWeight?: boolean;
  /** Heaviest set of the session, warm-ups excluded (kg). */
  maxWeight: number;
};

type WorkSet = Pick<ProgSet, 'weight' | 'reps' | 'setNumber' | 'rir' | 'isWarmup'>;

/** A session's working weight and the work done at it, or null when it has no working sets. */
export function summarizeWork(
  sets: readonly WorkSet[]
): Pick<SessionWork, 'weight' | 'reps' | 'totalReps' | 'avgRir' | 'maxWeight' | 'failedAtWeight'> | null {
  const working = sets.filter(s => !s.isWarmup);
  // A set with no reps (a failed attempt) doesn't set the working weight, unless that's all there is
  const done = working.filter(s => s.reps > 0);
  const pool = done.length > 0 ? done : working.filter(s => s.weight > 0);
  if (pool.length === 0) return null;
  // A loop, not Math.max(...): a crafted backup can hold thousands of sets in one session
  const weight = pool.reduce((m, s) => (s.weight > m ? s.weight : m), -Infinity);
  const atWeight = pool.filter(s => Math.abs(s.weight - weight) < SAME_WEIGHT_KG).sort((a, b) => a.setNumber - b.setNumber);
  const rated = atWeight.filter(s => s.rir !== null && s.rir !== undefined);
  return {
    weight,
    reps: atWeight.map(s => s.reps),
    totalReps: atWeight.reduce((a, s) => a + s.reps, 0),
    avgRir: rated.length === atWeight.length ? rated.reduce((a, s) => a + (s.rir as number), 0) / rated.length : null,
    maxWeight: weight,
    failedAtWeight: working.some(s => s.reps === 0 && Math.abs(s.weight - weight) < SAME_WEIGHT_KG),
  };
}

/** One lift's sessions with working sets, newest first. */
export function sessionsNewestFirst(sets: readonly ProgSet[]): SessionWork[] {
  const bySession = new Map<string, ProgSet[]>();
  for (const s of sets) {
    const list = bySession.get(s.sessionId);
    if (list) list.push(s);
    else bySession.set(s.sessionId, [s]);
  }
  const out: SessionWork[] = [];
  for (const [sessionId, list] of bySession) {
    const work = summarizeWork(list);
    if (!work) continue;
    const first = list[0]!;
    out.push({ sessionId, completedAt: first.completedAt, templateName: first.templateName, day: workoutKey(first.templateName) || 'other', ...work });
  }
  // completedAt is stored in whole seconds; break ties deterministically (ids start with a creation timestamp)
  return out.sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime() || b.sessionId.localeCompare(a.sessionId));
}

/**
 * For each session (newest first), the index of the session it's compared with: the next older
 * one on the same day, else the next older one, else -1. One pass from the oldest.
 */
export function linkPrevious(sessions: readonly SessionWork[]): number[] {
  const links = new Array<number>(sessions.length).fill(-1);
  const olderOnDay = new Map<string, number>();
  for (let i = sessions.length - 1; i >= 0; i--) {
    const day = sessions[i]!.day;
    const same = olderOnDay.get(day);
    links[i] = same !== undefined ? same : i + 1 < sessions.length ? i + 1 : -1;
    olderOnDay.set(day, i);
  }
  return links;
}

/** Index of the session `i` is compared with (see linkPrevious). */
export function previousIndex(sessions: readonly SessionWork[], i: number): number {
  const curr = sessions[i];
  if (!curr) return -1;
  for (let j = i + 1; j < sessions.length; j++) if (sessions[j]!.day === curr.day) return j;
  return i + 1 < sessions.length ? i + 1 : -1;
}

const sameWeight = (a: number, b: number) => Math.abs(a - b) < SAME_WEIGHT_KG;

/** Did `curr` progress on `prev`? Heavier, more reps at the same weight, or the same reps rated easier. */
export function progressed(prev: SessionWork, curr: SessionWork): boolean {
  if (curr.weight > prev.weight + SAME_WEIGHT_KG) return true;
  if (!sameWeight(curr.weight, prev.weight)) return false;
  if (curr.totalReps > prev.totalReps) return true;
  return curr.totalReps === prev.totalReps && curr.avgRir !== null && prev.avgRir !== null && curr.avgRir > prev.avgRir;
}

export type Judgement = {
  status: ProgressStatus;
  readyToIncrease: boolean;
  /** Sessions in a row (along the comparison chain) at the latest working weight. */
  sessionsAtWeight: number;
  /** Index of the compared session in the list, or -1. */
  previous: number;
};

/** Judge the session at `index` (default the latest) of a newest-first list. */
export function judge(sessions: readonly SessionWork[], targetRepMax: number | null, index = 0): Judgement {
  const last = sessions[index];
  if (!last || last.reps.length === 0) return { status: 'maintaining', readyToIncrease: false, sessionsAtWeight: 0, previous: -1 };
  const links = linkPrevious(sessions);
  const prevIdx = links[index]!;

  let sessionsAtWeight = 1;
  for (let j = prevIdx; j >= 0 && sameWeight(sessions[j]!.weight, last.weight); j = links[j]!) sessionsAtWeight++;

  const top = targetRepMax ?? DEFAULT_REP_MAX;
  if (!last.failedAtWeight && last.reps.every(r => r >= top)) return { status: 'progressing', readyToIncrease: true, sessionsAtWeight, previous: prevIdx };
  if (prevIdx >= 0 && progressed(sessions[prevIdx]!, last)) {
    return { status: 'progressing', readyToIncrease: false, sessionsAtWeight, previous: prevIdx };
  }
  const status = sessionsAtWeight >= STALL_SESSIONS ? 'stalled' : 'maintaining';
  return { status, readyToIncrease: false, sessionsAtWeight, previous: prevIdx };
}

// ---------------------------------------------------------------------------
// Suggested next weight
// ---------------------------------------------------------------------------

/** The jump for one increase, in the display unit. */
export function weightStep(equipment: string, unit: 'kg' | 'lbs'): number | null {
  if (equipment === 'bodyweight') return null;
  if (unit === 'lbs') return 5;
  return equipment === 'dumbbell' ? 2 : 2.5;
}

const KG_PER_LB = 1 / 2.20462;

/**
 * The next weight after a lift reached the top of its range: one step up, on the step grid of
 * the display unit (80 → 82.5 kg; 81 → 82.5 kg; 135 → 140 lb). Null for bodyweight or no weight,
 * where the advice is more reps. Returns kg, the display value, and the increase in display units.
 */
export function suggestNextWeight(
  currentKg: number,
  equipment: string,
  unit: 'kg' | 'lbs',
  exerciseId = ''
): { kg: number; display: number; increase: number } | null {
  const data = getPreferences().equipment;
  equipment = gearChoice(data, exerciseId)?.type ?? equipment;
  if (equipment === 'plateLoaded' && currentKg > 0) {
    const profile = activeGym(data) ?? newGym(unit, 'Standard');
    const base = convertLoad(gearChoice(data, exerciseId)?.baseKg ?? 0, 'kg', profile.unit);
    const current = convertLoad(currentKg, 'kg', profile.unit);
    const rule = profile.rules[exerciseId];
    const minimum = current + (rule && 'step' in rule ? rule.step : 0.01);
    const next = calculatePlates(base, profile.plates, minimum).find(p => p.total >= minimum - 0.001);
    if (!next) return null;
    const display = convertLoad(next.total, profile.unit, unit);
    if (display > 1000) return null;
    return { display, kg: convertLoad(next.total, profile.unit, 'kg'),
      increase: Math.round((display - convertLoad(currentKg, 'kg', unit)) * 100) / 100 };
  }
  const step = weightStep(equipment, unit);
  if (step === null || !(currentKg > 0)) return null;
  const gym = activeGym(getPreferences().equipment);
  if (gym && (gym.rules[exerciseId] || equipment in gym.steps)) {
    return nextLoad(gym, exerciseId, equipment, currentKg, unit);
  }
  // As displayed (lb to 0.1), so 61.235 kg reads as 135 lb, not 134.999
  const current = Math.round((unit === 'lbs' ? currentKg / KG_PER_LB : currentKg) * 10) / 10;
  // The next point on the step grid above the current weight (a small tolerance for rounding)
  const display = Math.round((Math.floor(current / step + 1e-6) + 1) * step * 100) / 100;
  const kg = unit === 'lbs' ? Math.round(display * KG_PER_LB * 1000) / 1000 : display;
  return { kg, display, increase: Math.round((display - current) * 100) / 100 };
}
