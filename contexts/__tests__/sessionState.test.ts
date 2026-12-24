import { parseSessionState, restoreFromState, snapshotSession, type RestState } from '../sessionState';
import type { LoggedSet } from '../restoreExercises';
import type { ActiveSetData, WorkoutExercise } from '@/types';

const NOW = 1_800_000_000_000;
const settings = { restSecondsOverride: null, weightUnitOverride: null };

const logged = (id: string, setNumber: number, extra: Partial<ActiveSetData> = {}): ActiveSetData => ({
  id,
  setNumber,
  reps: 8,
  weight: 60,
  completed: true,
  dbSynced: true,
  rir: null,
  isWarmup: false,
  ...extra,
});
const open = (setNumber: number, isWarmup = false): ActiveSetData => ({
  id: `pending-${setNumber}`,
  setNumber,
  reps: null,
  weight: null,
  completed: false,
  dbSynced: false,
  isWarmup,
});
const card = (id: string, exerciseId: string, sets: ActiveSetData[], extra: Partial<WorkoutExercise> = {}): WorkoutExercise => ({
  id,
  exerciseId,
  name: exerciseId.toUpperCase(),
  equipment: 'barbell',
  sets,
  settings,
  ...extra,
});
const row = (id: string, exerciseId: string, setNumber: number, extra: Partial<LoggedSet> = {}): LoggedSet => ({
  id,
  exerciseId,
  setNumber,
  reps: 8,
  weight: 60,
  rir: null,
  isWarmup: false,
  ...extra,
});

/** Save then restore, as a restart does. */
function roundTrip(exercises: WorkoutExercise[], rows: LoggedSet[], rest: RestState | null = null, infoFor = (_: string) => undefined as { name: string; equipment: string } | undefined) {
  const result = tryRoundTrip(exercises, rows, rest, infoFor);
  expect(result).not.toBeNull();
  return result!;
}

function tryRoundTrip(exercises: WorkoutExercise[], rows: LoggedSet[], rest: RestState | null = null, infoFor = (_: string) => undefined as { name: string; equipment: string } | undefined) {
  const parsed = parseSessionState(JSON.stringify(snapshotSession(exercises, rest)));
  expect(parsed).not.toBeNull();
  return restoreFromState(parsed!, rows, NOW, infoFor, () => settings);
}

describe('session state round trip (what a restart brings back)', () => {
  it('keeps the cards and their order, so a removed exercise stays gone', () => {
    // Bench was removed from a Squat, Bench, Row template: only Squat and Row are on screen
    const { exercises } = roundTrip([card('c1', 'squat', [open(1)]), card('c3', 'row', [open(1)])], []);
    expect(exercises.map(e => [e.id, e.exerciseId])).toEqual([['c1', 'squat'], ['c3', 'row']]);
  });

  it('keeps an exercise added mid-workout with nothing logged yet', () => {
    const { exercises } = roundTrip([card('c1', 'squat', [open(1)]), card('added', 'curl', [open(1), open(2)])], []);
    expect(exercises[1]).toMatchObject({ id: 'added', exerciseId: 'curl', name: 'CURL' });
    expect(exercises[1].sets).toHaveLength(2);
  });

  it('keeps each card’s number of rows (a swapped exercise keeps its own set count)', () => {
    const { exercises } = roundTrip([card('c1', 'leg-press', [logged('s1', 1), open(2), open(3), open(4), open(5)])], [row('s1', 'leg-press', 1)]);
    expect(exercises[0].sets.map(s => [s.setNumber, s.completed])).toEqual([[1, true], [2, false], [3, false], [4, false], [5, false]]);
  });

  it('takes logged values from the saved sets, and keeps warm-up rows and in-workout settings', () => {
    const { exercises } = roundTrip(
      [card('c1', 'squat', [logged('s1', 1, { isWarmup: true }), open(2, true), open(3)], { settings: { restSecondsOverride: 150, weightUnitOverride: 'lbs' } })],
      [row('s1', 'squat', 1, { reps: 5, weight: 100, isWarmup: true, rir: 2 })]
    );
    const sets = exercises[0].sets;
    expect(sets[0]).toMatchObject({ id: 's1', reps: 5, weight: 100, completed: true, dbSynced: true, isWarmup: true, rir: 2 });
    expect(sets[1]).toMatchObject({ completed: false, isWarmup: true });
    expect(sets[2]).toMatchObject({ completed: false, isWarmup: false });
    expect(exercises[0].settings).toEqual({ restSecondsOverride: 150, weightUnitOverride: 'lbs' });
  });

  it('opens a row whose saved set is gone', () => {
    const { exercises } = roundTrip([card('c1', 'squat', [logged('gone', 1), open(2)])], []);
    expect(exercises[0].sets[0]).toMatchObject({ setNumber: 1, completed: false, reps: null });
  });

  it('places a set logged after the last save into its open row', () => {
    const { exercises } = roundTrip([card('c1', 'squat', [logged('s1', 1), open(2), open(3)])], [row('s1', 'squat', 1), row('s2', 'squat', 2)]);
    expect(exercises[0].sets.map(s => [s.setNumber, s.id, s.completed])).toEqual([[1, 's1', true], [2, 's2', true], [3, expect.any(String), false]]);
  });

  it('adds a row for such a set when its card has no open row with that number', () => {
    const { exercises } = roundTrip([card('c1', 'squat', [logged('s1', 1)])], [row('s1', 'squat', 1), row('s2', 'squat', 2)]);
    expect(exercises[0].sets.map(s => s.id)).toEqual(['s1', 's2']);
  });

  it('gives such a set its own card when no card has its exercise, or skips it if unknown', () => {
    const infoFor = (id: string) => (id === 'dips' ? { name: 'Dips', equipment: 'bodyweight' } : undefined);
    const { exercises } = roundTrip([card('c1', 'squat', [open(1)])], [row('d1', 'dips', 1), row('x1', 'deleted-exercise', 1)], null, infoFor);
    expect(exercises.map(e => e.exerciseId)).toEqual(['squat', 'dips']);
    expect(exercises[1].sets.map(s => s.id)).toEqual(['d1']);
  });

  it('never gives one saved set to two cards of the same exercise', () => {
    const { exercises } = roundTrip([card('c1', 'squat', [logged('s1', 1)]), card('c2', 'squat', [logged('s1', 1)])], [row('s1', 'squat', 1)]);
    expect(exercises[0].sets[0].completed).toBe(true);
    expect(exercises[1].sets[0].completed).toBe(false);
  });

  it('puts such a set on the second card of an exercise when that card has its open row', () => {
    const { exercises } = roundTrip([card('a', 'bench', [logged('s1', 1)]), card('b', 'bench', [open(1)])], [row('s1', 'bench', 1), row('s2', 'bench', 1)]);
    expect(exercises.map(e => e.sets.map(s => s.id))).toEqual([['s1'], ['s2']]);
  });

  it('keeps effort chosen on an open row', () => {
    const { exercises } = roundTrip([card('c1', 'squat', [{ ...open(1), rir: 2 }])], []);
    expect(exercises[0].sets[0].rir).toBe(2);
  });

  it('gives up (so the template rebuild runs) when the result would repeat or skip a set number', () => {
    // Two saved sets with the same number on one card
    expect(tryRoundTrip([card('c1', 'squat', [logged('s1', 1), logged('s2', 2)])], [row('s1', 'squat', 1), row('s2', 'squat', 2), row('s3', 'squat', 2)])).toBeNull();
    // A gap: a set saved as #3 on a card with only #1
    expect(tryRoundTrip([card('c1', 'squat', [logged('s1', 1)])], [row('s1', 'squat', 1), row('s3', 'squat', 3)])).toBeNull();
    // The shape's number disagrees with the saved set's
    expect(tryRoundTrip([card('c1', 'squat', [logged('s1', 1), open(2)])], [row('s1', 'squat', 2)])).toBeNull();
  });

  it('brings back a rest that is still running, with its Lock Screen text', () => {
    const rest = { endsAtMs: NOW + 45_000, startedAtMs: NOW - 45_000, info: { next: 'Next: Squat, set 2 of 3', lastTime: null, overText: 'Time for set 2' } };
    expect(roundTrip([card('c1', 'squat', [open(1)])], [], rest).rest).toEqual(rest);
  });

  it('drops a rest that ended while the app was closed', () => {
    const rest = { endsAtMs: NOW - 1, startedAtMs: NOW - 90_000, info: null };
    expect(roundTrip([card('c1', 'squat', [open(1)])], [], rest).rest).toBeNull();
  });

  it('drops a corrupt rest more than an hour away', () => {
    const rest = { endsAtMs: NOW + 2 * 60 * 60_000, startedAtMs: null, info: null };
    expect(roundTrip([card('c1', 'squat', [open(1)])], [], rest).rest).toBeNull();
  });
});

describe('parseSessionState', () => {
  it('treats a missing or malformed value as no saved state', () => {
    expect(parseSessionState(null)).toBeNull();
    expect(parseSessionState('')).toBeNull();
    expect(parseSessionState('{not json')).toBeNull();
    expect(parseSessionState('[]')).toBeNull();
    expect(parseSessionState(JSON.stringify({ v: 2, cards: [] }))).toBeNull();
    // Cards that were there but are all unreadable
    expect(parseSessionState(JSON.stringify({ v: 1, cards: [{ id: 1 }] }))).toBeNull();
  });

  it('accepts an empty workout (every exercise removed)', () => {
    expect(parseSessionState(JSON.stringify({ v: 1, cards: [], rest: null }))?.cards).toEqual([]);
  });

  it('drops a card that repeats a set number', () => {
    const c = (id: string, nums: number[]) => ({ id, exerciseId: id, name: id, equipment: 'barbell', sets: nums.map(n => ({ setNumber: n })) });
    expect(parseSessionState(JSON.stringify({ v: 1, cards: [c('a', [1, 1]), c('b', [1, 2])] }))?.cards.map(x => x.id)).toEqual(['b']);
  });

  it('drops bad cards and rows, and clamps settings it does not recognise', () => {
    const raw = JSON.stringify({
      v: 1,
      cards: [
        { id: 'c1', exerciseId: 'squat', name: 'Squat', equipment: 'barbell', settings: { restSecondsOverride: -5, weightUnitOverride: 'stone' }, sets: [{ setNumber: 1 }, { setNumber: 0 }, 'x'] },
        { id: 'c2', exerciseId: 'row', name: 'Row', equipment: 'barbell', sets: [] },
        { id: 3 },
      ],
      rest: { endsAtMs: 'soon' },
    });
    const state = parseSessionState(raw);
    expect(state?.cards).toHaveLength(1);
    expect(state?.cards[0].sets).toEqual([{ setNumber: 1, loggedId: null, isWarmup: false, rir: null }]);
    expect(state?.cards[0].settings).toEqual(settings);
    expect(state?.rest).toBeNull();
  });
});

describe('parseSessionState limits', () => {
  const c = (id: string) => ({ id, exerciseId: 'squat', name: 'Squat', equipment: 'barbell', sets: [{ setNumber: 1 }] });

  it('keeps only the first card with a given id', () => {
    expect(parseSessionState(JSON.stringify({ v: 1, cards: [c('a'), c('a'), c('b')] }))?.cards.map(x => x.id)).toEqual(['a', 'b']);
  });

  it('treats an implausibly large workout as no saved state', () => {
    expect(parseSessionState(JSON.stringify({ v: 1, cards: Array.from({ length: 51 }, (_, i) => c(`c${i}`)) }))).toBeNull();
  });

  it('drops a rest start time that is after the end or over an hour before it', () => {
    const rest = (startedAtMs: number) => parseSessionState(JSON.stringify({ v: 1, cards: [c('a')], rest: { endsAtMs: NOW, startedAtMs } }))?.rest?.startedAtMs;
    expect(rest(NOW - 90_000)).toBe(NOW - 90_000);
    expect(rest(NOW + 1)).toBeNull();
    expect(rest(NOW - 2 * 60 * 60_000)).toBeNull();
  });
});

it('restores repeat targets as unchecked rows without recording a set', () => {
  const restored = roundTrip([card('repeat', 'press', [{ ...open(1, true), weight: 42.5, reps: 8 }])], []);
  expect(restored.exercises[0].sets[0]).toMatchObject({
    weight: 42.5, reps: 8, completed: false, isWarmup: true, dbSynced: false,
  });
});
