import { getStartOfWeek } from './dates';
import { stripDayPrefix, trainingDay } from './nextWorkout';
import { workoutKey } from './historyRecords';

/**
 * The Insights tab's charts, worked out from completed workouts only, so they update by
 * themselves as workouts are logged. Pure: the hook loads rows, these functions do the maths.
 */

export type InsightRange = '4w' | '12w' | 'all';

export type InsightSession = {
  id: string;
  templateId: string | null;
  templateName: string;
  startedAt: Date;
  completedAt: Date;
  durationSeconds: number | null;
};

export type InsightSet = {
  sessionId: string;
  exerciseId: string;
  setNumber: number;
  /** kg */
  weight: number;
  reps: number;
  /** The planned rest after the set (the owner sticks to it), seconds. */
  restSeconds: number | null;
};

export type InsightExercise = { id: string; name: string; primaryMuscle: string };

/** A workout this long was left running; it would skew the average. */
export const MAX_WORKOUT_SECONDS = 3 * 60 * 60;
/** Weights within this are the same (a weight logged in lbs is stored to 3 decimals of kg). */
const SAME_WEIGHT_KG = 0.1;

/** First day (Monday 00:00) the range covers. "All" starts at the first workout's week. */
export function rangeStart(range: InsightRange, now: Date, sessions: readonly InsightSession[]): Date {
  const thisWeek = getStartOfWeek(now);
  if (range === 'all') {
    const first = earliest(sessions);
    return first ? getStartOfWeek(first) : thisWeek;
  }
  const weeks = range === '4w' ? 4 : 12;
  // Calendar days, so a clock change can't shift the start off Monday midnight
  const start = new Date(thisWeek);
  start.setDate(start.getDate() - (weeks - 1) * 7);
  return start;
}

/** Earliest valid completion date; a corrupt (Invalid Date) value is skipped, not propagated. */
function earliest(sessions: readonly InsightSession[]): Date | null {
  let min: Date | null = null;
  for (const s of sessions) {
    const t = s.completedAt.getTime();
    if (Number.isNaN(t)) continue;
    if (!min || t < min.getTime()) min = s.completedAt;
  }
  return min;
}

/** Sessions completed from `start` up to `now`. A future date (from an imported backup) is left out. */
export function inRange(sessions: readonly InsightSession[], start: Date, now: Date): InsightSession[] {
  return sessions.filter(s => s.completedAt >= start && s.completedAt <= now);
}

// ---------------------------------------------------------------------------
// Workout days ("Upper", "Upper B"…), the x axis of most charts
// ---------------------------------------------------------------------------

export type DayGroup = { key: string; label: string; sessions: InsightSession[] };

/** The workout-day key for a session: History's key, or "other" for a workout with no name. */
export function dayKeyOf(templateName: string): string {
  return workoutKey(templateName) || 'other';
}

/**
 * At most this many workout days are charted (the most recently done). A real split has a
 * handful; this bounds the bars, chips and VoiceOver summaries for a strange imported backup.
 */
export const MAX_WORKOUT_DAYS = 12;

/**
 * Sessions grouped by workout day (History's filter key), ordered by the weekday each is
 * usually done on (from its latest session), so a Mon/Tue/Thu/Fri split reads in that order.
 */
export function groupByWorkoutDay(sessions: readonly InsightSession[]): DayGroup[] {
  const groups = new Map<string, DayGroup & { latest: Date }>();
  for (const s of sessions) {
    const key = dayKeyOf(s.templateName);
    const g = groups.get(key);
    if (g) {
      g.sessions.push(s);
      if (s.startedAt > g.latest) g.latest = s.startedAt;
    } else {
      groups.set(key, { key, label: stripDayPrefix(s.templateName).trim() || 'Other', sessions: [s], latest: s.startedAt });
    }
  }
  // The training day it started on (before 4am counts as the day before), so a late
  // session doesn't move its workout to the next weekday
  return [...groups.values()]
    .sort((a, b) => b.latest.getTime() - a.latest.getTime())
    .slice(0, MAX_WORKOUT_DAYS)
    .sort((a, b) => trainingDay(a.latest) - trainingDay(b.latest) || a.label.localeCompare(b.label))
    .map(({ key, label, sessions: list }) => ({ key, label, sessions: list }));
}

const avg = (values: readonly number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export type DayValue = { key: string; label: string; value: number; count: number };

// ---------------------------------------------------------------------------
// Workout time
// ---------------------------------------------------------------------------

export type WorkoutTime = {
  byDay: DayValue[];
  /** Minutes across every counted workout, or null with none. */
  averageMinutes: number | null;
  /** Workouts left out for running over 3 hours. */
  excluded: number;
};

export function workoutTime(sessions: readonly InsightSession[]): WorkoutTime {
  let excluded = 0;
  const counted = sessions.filter(s => {
    // Under a minute is a workout started by mistake, not a 0m workout
    if (!s.durationSeconds || s.durationSeconds < 60) return false;
    if (s.durationSeconds > MAX_WORKOUT_SECONDS) {
      excluded++;
      return false;
    }
    return true;
  });
  const byDay = groupByWorkoutDay(counted).map(g => ({
    key: g.key,
    label: g.label,
    value: Math.round((avg(g.sessions.map(s => s.durationSeconds as number)) ?? 0) / 60),
    count: g.sessions.length,
  }));
  const all = avg(counted.map(s => s.durationSeconds as number));
  return { byDay, averageMinutes: all === null ? null : Math.round(all / 60), excluded };
}

// ---------------------------------------------------------------------------
// Volume per workout (sets)
// ---------------------------------------------------------------------------

export type Volume = {
  /**
   * value = average sets per workout; exercises = average distinct exercises per workout;
   */
  byDay: (DayValue & { exercises: number })[];
  averageSets: number | null;
  /** One decimal, e.g. 5.3. */
  averageExercises: number | null;
  averageTonnageKg: number | null;
};

export function volume(sessions: readonly InsightSession[], sets: readonly InsightSet[]): Volume {
  const perSession = new Map<string, { sets: number; kg: number; exercises: Set<string> }>();
  for (const s of sets) {
    const v = perSession.get(s.sessionId) ?? { sets: 0, kg: 0, exercises: new Set<string>() };
    v.sets += 1;
    v.kg += s.weight * s.reps;
    v.exercises.add(s.exerciseId);
    perSession.set(s.sessionId, v);
  }
  // A workout with no logged sets says nothing about volume
  const withSets = sessions.filter(s => perSession.has(s.id));
  const byDay = groupByWorkoutDay(withSets).map(g => {
    const stats = g.sessions.map(s => perSession.get(s.id)!);
    return {
      key: g.key,
      label: g.label,
      value: Math.round(avg(stats.map(x => x.sets)) ?? 0),
      exercises: Math.round(avg(stats.map(x => x.exercises.size)) ?? 0),
      count: g.sessions.length,
    };
  });
  const stats = withSets.map(s => perSession.get(s.id)!);
  const sets_ = avg(stats.map(x => x.sets));
  const exercises = avg(stats.map(x => x.exercises.size));
  return {
    byDay,
    averageSets: sets_ === null ? null : Math.round(sets_),
    averageExercises: exercises === null ? null : Math.round(exercises * 10) / 10,
    averageTonnageKg: avg(stats.map(x => x.kg)),
  };
}

// ---------------------------------------------------------------------------
// Rest (planned)
// ---------------------------------------------------------------------------

export type Rest = { byDay: DayValue[]; averageSeconds: number | null };

export function rest(sessions: readonly InsightSession[], sets: readonly InsightSet[]): Rest {
  const bySession = new Map<string, number[]>();
  for (const s of sets) {
    if (s.restSeconds === null || s.restSeconds <= 0) continue;
    const list = bySession.get(s.sessionId);
    if (list) list.push(s.restSeconds);
    else bySession.set(s.sessionId, [s.restSeconds]);
  }
  const withRest = sessions.filter(s => bySession.has(s.id));
  const byDay = groupByWorkoutDay(withRest).map(g => ({
    key: g.key,
    label: g.label,
    value: Math.round(avg(g.sessions.flatMap(s => bySession.get(s.id)!)) ?? 0),
    count: g.sessions.length,
  }));
  const all = avg(withRest.flatMap(s => bySession.get(s.id)!));
  return { byDay, averageSeconds: all === null ? null : Math.round(all) };
}

// ---------------------------------------------------------------------------
// Consistency
// ---------------------------------------------------------------------------

export type ConsistencyWeek = { start: Date; count: number; inProgress: boolean };

export type Consistency = {
  /** The range's weeks (at most MAX_WEEKS), oldest first. */
  weeks: ConsistencyWeek[];
  /** Workouts planned per week (scheduled weekdays), or null with no schedule. */
  plan: number | null;
  /**
   * Weeks in a row on plan, over all history (not just the range), ending with the latest
   * finished week; this week counts once it's met.
   */
  streak: number;
  /** Average over finished weeks in the range since the first workout, or null with none. */
  perWeek: number | null;
};

/** A corrupt date (e.g. from an imported backup) must not make "All" draw millions of weeks. */
export const MAX_WEEKS = 520;

/**
 * Workouts planned per week: the scheduled weekdays of the split being followed. With
 * several scheduled splits, the one the latest workout came from; null when that can't be
 * told (templates from several splits can't say which is current).
 */
export function plannedPerWeek(
  templates: readonly { id?: string; splitId?: string | null; dayOfWeek: number | null }[],
  latestTemplateId: string | null = null
): number | null {
  const scheduled = templates.filter(t => t.dayOfWeek !== null);
  const splits = new Set(scheduled.map(t => t.splitId ?? null));
  let pool = scheduled;
  if (splits.size > 1) {
    const current = templates.find(t => t.id !== undefined && t.id === latestTemplateId)?.splitId;
    if (current === undefined) return null;
    pool = scheduled.filter(t => (t.splitId ?? null) === current);
  }
  const days = new Set(pool.map(t => t.dayOfWeek));
  return days.size > 0 ? days.size : null;
}

/** Calendar weeks from `from` to this week, counting workouts in each. */
function weeksBetween(sessions: readonly InsightSession[], from: Date, now: Date): ConsistencyWeek[] {
  const thisWeek = getStartOfWeek(now).getTime();
  const counts = new Map<number, number>();
  for (const s of sessions) {
    const w = getStartOfWeek(s.completedAt).getTime();
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  const earliest = new Date(thisWeek);
  earliest.setDate(earliest.getDate() - (MAX_WEEKS - 1) * 7);
  const first = getStartOfWeek(from) < earliest ? earliest : getStartOfWeek(from);
  const weeks: ConsistencyWeek[] = [];
  // Step by calendar week (not 7 × 24 h), so a clock change never skips or repeats a week
  for (let d = new Date(first); d.getTime() <= thisWeek; d.setDate(d.getDate() + 7)) {
    const w = getStartOfWeek(d).getTime();
    weeks.push({ start: new Date(w), count: counts.get(w) ?? 0, inProgress: w === thisWeek });
  }
  return weeks;
}

/** `allSessions` is every completed workout: the streak looks past the range. */
export function consistency(
  allSessions: readonly InsightSession[],
  start: Date,
  now: Date,
  plan: number | null
): Consistency {
  const firstWorkout = earliest(allSessions);
  // Weeks before the first workout aren't missed weeks, so the chart starts at the first workout
  const from = firstWorkout && firstWorkout > start ? firstWorkout : start;
  const weeks = weeksBetween(allSessions, from, now);

  let streak = 0;
  if (plan !== null && firstWorkout) {
    const history = weeksBetween(allSessions, firstWorkout, now);
    const finished = history.filter(w => !w.inProgress);
    for (let i = finished.length - 1; i >= 0 && finished[i]!.count >= plan; i--) streak++;
    const current = history[history.length - 1];
    if (current?.inProgress && current.count >= plan) streak++;
  }

  const finished = weeks.filter(w => !w.inProgress);
  const perWeek = finished.length ? Math.round((finished.reduce((a, w) => a + w.count, 0) / finished.length) * 10) / 10 : null;
  return { weeks, plan, streak, perWeek };
}

// ---------------------------------------------------------------------------
// Progression by body part (double progression)
// ---------------------------------------------------------------------------

export type Verdict = 'progressed' | 'held' | 'dropped';

export const BODY_PARTS = [
  { key: 'chest', label: 'Chest', muscles: ['chest'] },
  { key: 'back', label: 'Back', muscles: ['back'] },
  { key: 'legs', label: 'Legs', muscles: ['quads', 'hamstrings', 'glutes', 'calves'] },
  { key: 'shoulders', label: 'Shoulders', muscles: ['shoulders'] },
  { key: 'arms', label: 'Arms', muscles: ['biceps', 'triceps', 'forearms'] },
  { key: 'core', label: 'Core', muscles: ['core'] },
] as const;

export type BodyPartKey = (typeof BODY_PARTS)[number]['key'] | 'other';

export function bodyPartOf(muscle: string): BodyPartKey {
  return BODY_PARTS.find(p => (p.muscles as readonly string[]).includes(muscle))?.key ?? 'other';
}

/** A session's working weight (its heaviest) and the reps done at it. */
export function workingSet(sets: readonly { weight: number; reps: number }[]): { weight: number; reps: number; firstReps: number } | null {
  // A set with no reps (a failed attempt) doesn't set the working weight, unless that's all there is
  const done = sets.filter(s => s.reps > 0);
  const weighted = done.length > 0 ? done : sets.filter(s => s.weight > 0);
  if (weighted.length === 0) return null;
  const weight = Math.max(...weighted.map(s => s.weight));
  const atWeight = weighted.filter(s => Math.abs(s.weight - weight) < SAME_WEIGHT_KG);
  return { weight, reps: atWeight.reduce((a, s) => a + s.reps, 0), firstReps: atWeight[0]!.reps };
}

/**
 * Double progression: heavier is progress (even with fewer reps, the reset to the bottom of
 * the range); at the same weight, more reps is progress, the same is held, fewer is a drop;
 * lighter is a drop.
 */
export function compareSessions(prev: { weight: number; reps: number }, curr: { weight: number; reps: number }): Verdict {
  if (curr.weight > prev.weight + SAME_WEIGHT_KG) return 'progressed';
  if (curr.weight < prev.weight - SAME_WEIGHT_KG) return 'dropped';
  if (curr.reps > prev.reps) return 'progressed';
  if (curr.reps < prev.reps) return 'dropped';
  return 'held';
}

export type LiftSummary = {
  exerciseId: string;
  name: string;
  /** Latest working weight (kg) and the first working set's reps, e.g. 105 × 8. */
  weight: number;
  reps: number;
  /** The latest comparison in the range. */
  verdict: Verdict;
};

export type BodyPartProgress = {
  key: BodyPartKey;
  label: string;
  /** Lifts by their latest verdict in the range. */
  progressed: number;
  held: number;
  dropped: number;
  /** Lifts with a verdict. */
  total: number;
  lifts: LiftSummary[];
};

/**
 * Each lift's sessions in the range are compared with that lift's previous session on the
 * same workout day (which may be before the range); the latest comparison is the lift's verdict.
 * A lift done heavy on Lower and light on Lower B is never compared across the two, and its
 * first session on a new day has nothing to compare with yet. `dayKey` limits it to one day.
 * One forward pass per lift, so it stays linear however many sessions a backup holds.
 */
export function progressionByBodyPart(
  allSessions: readonly InsightSession[],
  allSets: readonly InsightSet[],
  exercises: ReadonlyMap<string, InsightExercise>,
  start: Date,
  dayKey: string | null = null
): BodyPartProgress[] {
  const sessionById = new Map(allSessions.map(s => [s.id, s]));
  const dayOf = new Map(allSessions.map(s => [s.id, dayKeyOf(s.templateName)]));
  // exercise → session → sets
  const byLift = new Map<string, Map<string, InsightSet[]>>();
  for (const set of allSets) {
    if (!sessionById.has(set.sessionId)) continue;
    let sessions = byLift.get(set.exerciseId);
    if (!sessions) byLift.set(set.exerciseId, (sessions = new Map()));
    const list = sessions.get(set.sessionId);
    if (list) list.push(set);
    else sessions.set(set.sessionId, [set]);
  }

  const parts = new Map<BodyPartKey, BodyPartProgress>();
  for (const [exerciseId, sessions] of byLift) {
    const exercise = exercises.get(exerciseId);
    if (!exercise) continue;
    const ordered = [...sessions.entries()]
      .map(([sessionId, sets]) => ({
        session: sessionById.get(sessionId)!,
        day: dayOf.get(sessionId)!,
        work: workingSet([...sets].sort((a, b) => a.setNumber - b.setNumber)),
      }))
      .filter((x): x is { session: InsightSession; day: string; work: NonNullable<ReturnType<typeof workingSet>> } => x.work !== null)
      .sort((a, b) => a.session.completedAt.getTime() - b.session.completedAt.getTime());

    let latest: LiftSummary | null = null;
    const lastOnDay = new Map<string, (typeof ordered)[number]>();
    for (const curr of ordered) {
      const prev = lastOnDay.get(curr.day);
      lastOnDay.set(curr.day, curr);
      if (!prev || curr.session.completedAt < start) continue;
      if (dayKey !== null && curr.day !== dayKey) continue;
      latest = {
        exerciseId,
        name: exercise.name,
        weight: curr.work.weight,
        reps: curr.work.firstReps,
        verdict: compareSessions(prev.work, curr.work),
      };
    }
    if (!latest) continue;

    const key = bodyPartOf(exercise.primaryMuscle);
    const label = BODY_PARTS.find(p => p.key === key)?.label ?? 'Other';
    const part = parts.get(key) ?? { key, label, progressed: 0, held: 0, dropped: 0, total: 0, lifts: [] };
    part[latest.verdict]++;
    part.total++;
    part.lifts.push(latest);
    parts.set(key, part);
  }

  const order: BodyPartKey[] = [...BODY_PARTS.map(p => p.key), 'other'];
  return order.flatMap(k => {
    const p = parts.get(k);
    return p ? [{ ...p, lifts: p.lifts.sort((a, b) => a.name.localeCompare(b.name)) }] : [];
  });
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

/** 135 → "2:15". */
export function formatRest(seconds: number): string {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Average weight × reps per workout: "4.2 t" / "9.3k lb", or "620 kg" / "850 lb" below a
 * thousand. Empty for nothing lifted (bodyweight only), so no "0.0 t".
 */
export function formatTonnage(kg: number, unit: 'kg' | 'lbs'): string {
  if (!(kg > 0)) return '';
  const value = unit === 'lbs' ? kg * 2.20462 : kg;
  if (value < 1000) return `${Math.round(value)} ${unit === 'lbs' ? 'lb' : 'kg'}`;
  return unit === 'lbs' ? `${(Math.round(value / 100) / 10).toFixed(1)}k lb` : `${(Math.round(value / 100) / 10).toFixed(1)} t`;
}

/** 90 → "1 minute 30 seconds", for VoiceOver (it reads "1:30" as a time of day). */
export function spokenRest(seconds: number): string {
  const total = Math.round(seconds);
  const m = Math.floor(total / 60);
  const s = total % 60;
  const parts = [m > 0 ? `${m} ${m === 1 ? 'minute' : 'minutes'}` : '', s > 0 ? `${s} ${s === 1 ? 'second' : 'seconds'}` : ''];
  return parts.filter(Boolean).join(' ') || '0 seconds';
}
