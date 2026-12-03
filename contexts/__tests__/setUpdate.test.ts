import { planSetUpdate } from '../setUpdate';
import type { ActiveSetData } from '@/types';

const set = (n: number, over: Partial<ActiveSetData> = {}): ActiveSetData => ({
  id: `set-${n}`,
  setNumber: n,
  reps: 8,
  weight: 80,
  completed: true,
  dbSynced: true,
  ...over,
});

describe('planSetUpdate', () => {
  it('changes only the chosen set and names its row', () => {
    const sets = [set(1), set(2), set(3)];
    const plan = planSetUpdate(sets, 2, 6, 82.5);
    expect(plan?.id).toBe('set-2');
    expect(plan?.sets.map(s => [s.reps, s.weight])).toEqual([[8, 80], [6, 82.5], [8, 80]]);
    expect(plan?.sets[0]).toBe(sets[0]);
  });

  it('keeps the stored weight when none is given', () => {
    const plan = planSetUpdate([set(1, { weight: 81.647 })], 1, 6, null);
    expect(plan).toMatchObject({ reps: 6, weight: 81.647, previous: { reps: 8, weight: 81.647 } });
  });

  it('refuses out-of-range values', () => {
    expect(planSetUpdate([set(1)], 1, 0, 80)).toBeNull();
    expect(planSetUpdate([set(1)], 1, 6.5, 80)).toBeNull();
    expect(planSetUpdate([set(1)], 1, 6, Number.NaN)).toBeNull();
    expect(planSetUpdate([set(1)], 1, 6, -1)).toBeNull();
    expect(planSetUpdate([set(1)], 1, 6, 5000)).toBeNull();
  });

  it('does nothing when the values are unchanged', () => {
    expect(planSetUpdate([set(1)], 1, 8, 80)).toBeNull();
  });

  it('does nothing for a set that is not logged, still saving, or missing', () => {
    expect(planSetUpdate([set(1, { completed: false, reps: null, weight: null })], 1, 6, 80)).toBeNull();
    expect(planSetUpdate([set(1, { dbSynced: false })], 1, 6, 80)).toBeNull();
    expect(planSetUpdate([set(1)], 4, 6, 80)).toBeNull();
  });
});
