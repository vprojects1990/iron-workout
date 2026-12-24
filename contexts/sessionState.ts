import type { ActiveSetData, ExerciseSettings, WorkoutExercise } from '@/types';
import type { RestActivityInfo } from '@/utils/restActivity';
import type { LoggedSet } from './restoreExercises';

/**
 * The shape of a workout in progress, saved with its session so a restart brings back exactly
 * what was on screen: which cards, in what order, how many rows each, which rows are warm-ups,
 * and a running rest. Logged values are not copied here: set_logs stays the record of those,
 * and rows are matched back to it by id.
 */
export type SessionState = {
  v: 1;
  cards: CardState[];
  rest: RestState | null;
};

type CardState = {
  id: string;
  exerciseId: string;
  name: string;
  equipment: string;
  settings: ExerciseSettings;
  sets: { target?: { weight: number; reps: number }; setNumber: number; loggedId: string | null; isWarmup: boolean; rir: number | null }[];
};

export type RestState = { endsAtMs: number; startedAtMs: number | null; info: RestActivityInfo | null };

/** Build the saved form of a workout in progress. */
export function snapshotSession(exercises: readonly WorkoutExercise[], rest: RestState | null): SessionState {
  return {
    v: 1,
    cards: exercises.map(ex => ({
      id: ex.id,
      exerciseId: ex.exerciseId,
      name: ex.name,
      equipment: ex.equipment,
      settings: { restSecondsOverride: ex.settings.restSecondsOverride, weightUnitOverride: ex.settings.weightUnitOverride },
      sets: ex.sets.map(s => ({
        setNumber: s.setNumber,
        ...(!s.completed && s.weight !== null && s.reps !== null
          ? { target: { weight: s.weight, reps: s.reps } } : {}),
        loggedId: s.completed ? s.id : null,
        isWarmup: s.isWarmup ?? false,
        rir: s.rir ?? null,
      })),
    })),
    rest,
  };
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length <= 200;
/** More than this is not a workout this app saved: treat it as no saved state. */
const MAX_CARDS = 50;
const MAX_ROWS = 100;
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function parseSettings(v: unknown): ExerciseSettings {
  const o = isObj(v) ? v : {};
  const rest = o.restSecondsOverride;
  const unit = o.weightUnitOverride;
  return {
    restSecondsOverride: isInt(rest) && rest >= 0 && rest <= 3600 ? rest : null,
    weightUnitOverride: unit === 'kg' || unit === 'lbs' ? unit : null,
  };
}

function parseInfo(v: unknown): RestActivityInfo | null {
  if (!isObj(v) || !isStr(v.next) || !isStr(v.overText)) return null;
  return { next: v.next, overText: v.overText, lastTime: isStr(v.lastTime) ? v.lastTime : null };
}

/**
 * Read the saved column. Anything malformed means "no saved state" (null), and the caller falls
 * back to rebuilding from the template, as before this was saved. A bad card or row is dropped.
 */
export function parseSessionState(raw: string | null | undefined): SessionState | null {
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObj(value) || value.v !== 1 || !Array.isArray(value.cards) || value.cards.length > MAX_CARDS) return null;
  const cards: CardState[] = [];
  const seenIds = new Set<string>();
  for (const c of value.cards) {
    if (!isObj(c) || !isStr(c.id) || !isStr(c.exerciseId) || !isStr(c.name) || !isStr(c.equipment) || !Array.isArray(c.sets)) continue;
    // Card ids must be unique (remove and undo find a card by id)
    if (seenIds.has(c.id) || c.sets.length > MAX_ROWS) continue;
    seenIds.add(c.id);
    const sets = c.sets
      .filter(isObj)
      .filter(s => isInt(s.setNumber) && s.setNumber > 0)
      .map(s => ({
        setNumber: s.setNumber as number,
        ...(isObj(s.target) && isNum(s.target.weight) && s.target.weight >= 0 && isInt(s.target.reps) && s.target.reps > 0
          ? { target: { weight: s.target.weight, reps: s.target.reps } } : {}),
        loggedId: isStr(s.loggedId) ? s.loggedId : null,
        isWarmup: s.isWarmup === true,
        rir: isInt(s.rir) && s.rir >= 0 && s.rir <= 10 ? s.rir : null,
      }));
    // One row per number: a repeated number is a bad save
    if (sets.length === 0 || new Set(sets.map(s => s.setNumber)).size !== sets.length) continue;
    cards.push({ id: c.id, exerciseId: c.exerciseId, name: c.name, equipment: c.equipment, settings: parseSettings(c.settings), sets });
  }
  // Cards that were there but all unreadable: rebuild from the template instead (an empty list
  // is fine, every exercise may have been removed)
  if (value.cards.length > 0 && cards.length === 0) return null;
  const r = value.rest;
  const rest: RestState | null =
    isObj(r) && isNum(r.endsAtMs)
      ? {
          endsAtMs: r.endsAtMs,
          // A start after the end, or more than an hour before it, isn't a real rest
          startedAtMs: isNum(r.startedAtMs) && r.startedAtMs <= r.endsAtMs && r.endsAtMs - r.startedAtMs <= 60 * 60_000 ? r.startedAtMs : null,
          info: parseInfo(r.info),
        }
      : null;
  return { v: 1, cards, rest };
}

/**
 * Rebuild the workout from its saved shape and the sets actually saved (set_logs, the record).
 * - A row saved as logged takes its values from its set_logs row; if that row is gone, it
 *   comes back as an open row.
 * - A saved set the shape doesn't know about (logged just before the app closed, before the
 *   shape was written) goes to the first card of that exercise, filling the open row with its
 *   number or added in order. With no such card it gets a card of its own after the others,
 *   if `infoFor` knows the exercise.
 * - A rest that has already ended is dropped.
 * Returns null when the result wouldn't be numbered 1..n on every card (the shape and the saved
 * sets disagree), so the caller rebuilds from the template instead.
 */
export function restoreFromState(
  state: SessionState,
  rows: readonly LoggedSet[],
  now: number,
  infoFor: (exerciseId: string) => { name: string; equipment: string } | undefined,
  settingsFor: (exerciseId: string) => ExerciseSettings
): { exercises: WorkoutExercise[]; rest: RestState | null } | null {
  const byId = new Map(rows.map(r => [r.id, r]));
  const used = new Set<string>();
  const stamp = now;

  const openRow = (cardId: string, setNumber: number, isWarmup: boolean, rir: number | null = null): ActiveSetData => ({
    id: `pending-${stamp}-${cardId}-${setNumber}`,
    setNumber,
    reps: null,
    weight: null,
    completed: false,
    dbSynced: false,
    rir,
    isWarmup,
  });
  const loggedRow = (row: LoggedSet, setNumber: number): ActiveSetData => ({
    id: row.id,
    setNumber,
    reps: row.reps,
    weight: row.weight,
    completed: true,
    dbSynced: true,
    rir: row.rir ?? null,
    isWarmup: row.isWarmup ?? false,
  });

  const exercises: WorkoutExercise[] = state.cards.map(card => ({
    id: card.id,
    exerciseId: card.exerciseId,
    name: card.name,
    equipment: card.equipment,
    settings: card.settings,
    sets: card.sets.map(s => {
      const row = s.loggedId ? byId.get(s.loggedId) : undefined;
      // A row must still belong to this exercise (ids are unique, but be strict)
      if (row && row.exerciseId === card.exerciseId && !used.has(row.id)) {
        used.add(row.id);
        // set_logs' number is the record; the check below catches a shape that disagrees
        return loggedRow(row, row.setNumber);
      }
      return { ...openRow(card.id, s.setNumber, s.isWarmup, s.rir), ...s.target };
    }),
  }));

  // Saved sets the shape didn't know about, in set order
  const leftovers = rows.filter(r => !used.has(r.id)).sort((a, b) => a.setNumber - b.setNumber);
  for (const row of leftovers) {
    const cards = exercises.filter(e => e.exerciseId === row.exerciseId);
    // The open row with its number, on any card of that exercise
    const withOpen = cards.find(c => c.sets.some(s => s.setNumber === row.setNumber && !s.completed));
    if (withOpen) {
      withOpen.sets = withOpen.sets.map(s => (s.setNumber === row.setNumber && !s.completed ? loggedRow(row, row.setNumber) : s));
      continue;
    }
    let card = cards[cards.length - 1];
    if (!card) {
      const info = infoFor(row.exerciseId);
      if (!info) continue;
      card = { id: `${row.exerciseId}-restored-${stamp}`, exerciseId: row.exerciseId, name: info.name, equipment: info.equipment, settings: settingsFor(row.exerciseId), sets: [] };
      exercises.push(card);
    }
    card.sets.push(loggedRow(row, row.setNumber));
  }

  for (const card of exercises) {
    card.sets.sort((a, b) => a.setNumber - b.setNumber);
    if (card.sets.length === 0) card.sets.push(openRow(card.id, 1, false));
  }
  // Every card must be numbered 1..n with no repeats (adding, logging and deleting all go by
  // number). If not, the shape and the saved sets disagree: rebuild from the template instead
  if (!exercises.every(c => c.sets.every((s, i) => s.setNumber === i + 1))) return null;

  // A rest that has ended, or a corrupt one more than an hour away, is dropped
  const left = state.rest ? state.rest.endsAtMs - now : 0;
  const rest = state.rest && left >= 1000 && left <= 60 * 60_000 ? state.rest : null;
  return { exercises, rest };
}
