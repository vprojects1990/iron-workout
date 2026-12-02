import { buildRestInfo } from '../restActivityInfo';
import type { WorkoutExercise } from '@/types/workout';

const set = (n: number, completed: boolean) => ({
  id: `${n}`,
  setNumber: n,
  reps: completed ? 8 : null,
  weight: completed ? 80 : null,
  completed,
  dbSynced: completed,
});

const exercise = (id: string, name: string, sets: ReturnType<typeof set>[]): WorkoutExercise => ({
  id,
  exerciseId: `${id}-ex`,
  name,
  equipment: 'barbell',
  sets,
  settings: { restSecondsOverride: null, weightUnitOverride: null },
});

const kg = (w: number) => `${w} kg`;

describe('buildRestInfo', () => {
  const squat = exercise('squat', 'Squat', [set(1, true), set(2, false), set(3, false), set(4, false)]);
  const press = exercise('press', 'Leg Press', [set(1, false), set(2, false), set(3, false)]);
  const previous = new Map([['squat-ex', [{ weight: 80, reps: 8 }, { weight: 80, reps: 8 }, { weight: 82.5, reps: 6 }]]]);

  it('points to the next set on the same card, with last time’s values', () => {
    // Set 2 was just logged but the list still shows it open
    expect(buildRestInfo([squat, press], 'squat', 2, previous, kg)).toEqual({
      next: 'Next: Squat, set 3 of 4',
      lastTime: 'Last time 82.5 kg × 6',
      overText: 'Time for set 3',
    });
  });

  it('moves on to the next exercise after the last set', () => {
    const done = exercise('squat', 'Squat', [set(1, true), set(2, true), set(3, false)]);
    expect(buildRestInfo([done, press], 'squat', 3, previous, kg)).toEqual({
      next: 'Next: Leg Press, set 1 of 3',
      lastTime: null,
      overText: 'Time for Leg Press',
    });
  });

  it('says so when every set is logged', () => {
    const done = exercise('squat', 'Squat', [set(1, true), set(2, false)]);
    expect(buildRestInfo([done], 'squat', 2, previous, kg).next).toBe('All sets logged');
  });

  it('uses the exercise’s own unit for last time', () => {
    const lbs = (w: number) => `${Math.round(w * 2.20462 * 10) / 10} lbs`;
    expect(buildRestInfo([squat], 'squat', 2, previous, lbs).lastTime).toBe('Last time 181.9 lbs × 6');
  });
});
