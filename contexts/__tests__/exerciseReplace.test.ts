import type { WorkoutExercise } from '@/types';
import { planExerciseReplace, applySwap, dropSwapsTo, parseSwaps, applySwapsToTemplate } from '../exerciseReplace';

const settings = { restSecondsOverride: 90, weightUnitOverride: null };
const set = (n: number, completed = false) => ({
  id: `s-${n}`, setNumber: n, reps: completed ? 8 : null, weight: completed ? 60 : null, completed, dbSynced: completed,
});
const card = (id: string, exerciseId: string, sets: WorkoutExercise['sets'] = [set(1), set(2), set(3)]): WorkoutExercise => ({
  id, exerciseId, name: exerciseId, equipment: 'machine', sets, settings: { restSecondsOverride: null, weightUnitOverride: null },
});
const workout = [card('i1', 'chest-press'), card('i2', 'lat-pulldown'), card('i3', 'lateral-raise')];
const fly = { exerciseId: 'chest-fly', name: 'Chest Fly', equipment: 'machine' };

describe('planExerciseReplace', () => {
  it('swaps in the same slot, keeping the set count with empty sets and the new settings', () => {
    const plan = planExerciseReplace(workout, 'i1', fly, settings, 7);
    if (!plan.ok) throw new Error(plan.reason);
    expect(plan.exercises.map(e => e.exerciseId)).toEqual(['chest-fly', 'lat-pulldown', 'lateral-raise']);
    const swapped = plan.exercises[0]!;
    expect(swapped.name).toBe('Chest Fly');
    expect(swapped.sets).toHaveLength(3);
    expect(swapped.sets.every(s => !s.completed && s.reps === null)).toBe(true);
    expect(swapped.settings).toBe(settings);
    expect(plan).toMatchObject({ from: 'chest-press', to: 'chest-fly' });
    expect(plan.exercises[1]).toBe(workout[1]);
  });

  it('refuses once a set is logged', () => {
    const logged = [card('i1', 'chest-press', [set(1, true), set(2)])];
    expect(planExerciseReplace(logged, 'i1', fly, settings)).toEqual({ ok: false, reason: 'has-logged-sets' });
  });

  it('refuses an exercise already in the workout', () => {
    const plan = planExerciseReplace(workout, 'i1', { ...fly, exerciseId: 'lat-pulldown' }, settings);
    expect(plan).toEqual({ ok: false, reason: 'already-present' });
  });

  it('does nothing for the same exercise or an unknown card', () => {
    expect(planExerciseReplace(workout, 'i1', { ...fly, exerciseId: 'chest-press' }, settings)).toEqual({ ok: false, reason: 'same-exercise' });
    expect(planExerciseReplace(workout, 'nope', fly, settings)).toEqual({ ok: false, reason: 'not-found' });
  });
});

describe('applySwap', () => {
  it('records a swap against the template exercise', () => {
    expect(applySwap({}, 'a', 'b')).toEqual({ a: 'b' });
  });
  it('stores a chain A→B→C as A→C', () => {
    expect(applySwap({ a: 'b' }, 'b', 'c')).toEqual({ a: 'c' });
  });
  it('keeps one slot per exercise: an older swap into the same exercise is dropped', () => {
    expect(applySwap({ x: 'y' }, 'a', 'y')).toEqual({ a: 'y' });
  });
  it('ignores __proto__', () => {
    expect(applySwap({}, '__proto__', 'b')).toEqual({});
  });
  it('removes the entry when swapped back', () => {
    expect(applySwap({ a: 'b', x: 'y' }, 'b', 'a')).toEqual({ x: 'y' });
  });
});

describe('dropSwapsTo', () => {
  it('forgets swaps into a removed exercise', () => {
    expect(dropSwapsTo({ a: 'b', c: 'd' }, 'b')).toEqual({ c: 'd' });
  });
});

describe('parseSwaps', () => {
  it('reads stored swaps and ignores anything malformed', () => {
    expect(parseSwaps('{"a":"b"}')).toEqual({ a: 'b' });
    expect(parseSwaps(null)).toEqual({});
    expect(parseSwaps('not json')).toEqual({});
    expect(parseSwaps('["a"]')).toEqual({});
    expect(parseSwaps('{"a":1,"b":"c"}')).toEqual({ b: 'c' });
    expect(Object.getPrototypeOf(parseSwaps('{"__proto__":"x"}'))).toBe(Object.prototype);
  });
});

describe('applySwapsToTemplate', () => {
  const template = [
    { exerciseId: 'chest-press', name: 'Chest Press', equipment: 'machine', targetSets: 3 },
    { exerciseId: 'lat-pulldown', name: 'Lat Pulldown', equipment: 'cable', targetSets: 4 },
  ];
  it('puts the replacement in the template slot, keeping its target sets', () => {
    const out = applySwapsToTemplate(template, { 'chest-press': 'chest-fly' }, [{ exerciseId: 'chest-fly', name: 'Chest Fly', equipment: 'machine' }]);
    expect(out).toEqual([
      { exerciseId: 'chest-fly', name: 'Chest Fly', equipment: 'machine', targetSets: 3 },
      template[1],
    ]);
  });
  it('keeps the original when the replacement no longer exists', () => {
    expect(applySwapsToTemplate(template, { 'chest-press': 'gone' }, [])).toEqual(template);
  });
  it('never gives the workout a second card of an exercise already in the template', () => {
    const out = applySwapsToTemplate(template, { 'chest-press': 'lat-pulldown' }, [{ exerciseId: 'lat-pulldown', name: 'Lat Pulldown', equipment: 'cable' }]);
    expect(out).toEqual(template);
  });
  it('ignores inherited keys', () => {
    expect(applySwapsToTemplate([{ exerciseId: 'toString', name: 'x', equipment: 'y' }], {}, [])).toEqual([{ exerciseId: 'toString', name: 'x', equipment: 'y' }]);
  });
});

describe('replacing a card with warm-ups', () => {
  it('keeps the warm-up rows as warm-ups for the new lift', () => {
    const withWarmups = [card('i1', 'chest-press', [{ ...set(1), isWarmup: true }, set(2), set(3)])];
    const plan = planExerciseReplace(withWarmups, 'i1', fly, settings, 7);
    if (!plan.ok) throw new Error(plan.reason);
    expect(plan.exercises[0]!.sets.map(s => !!s.isWarmup)).toEqual([true, false, false]);
  });
});
