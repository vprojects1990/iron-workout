import { planSetRemoval } from '../setRemoval';
import type { ActiveSetData } from '@/types';

const set = (n: number, completed: boolean, id = completed ? `set-${n}00-${n}-x` : `pending-${n}`): ActiveSetData => ({
  id,
  setNumber: n,
  reps: completed ? 8 : null,
  weight: completed ? 60 : null,
  completed,
  dbSynced: completed,
});

describe('planSetRemoval', () => {
  it('removes a trailing unlogged set without touching the database', () => {
    const r = planSetRemoval([set(1, true), set(2, false), set(3, false)], 3);
    expect(r?.sets.map(s => s.setNumber)).toEqual([1, 2]);
    expect(r?.deleteId).toBeNull();
    expect(r?.renumber).toEqual([]);
  });

  it('renumbers logged sets below a deleted unlogged one', () => {
    const r = planSetRemoval([set(1, true), set(2, false), set(3, true)], 2);
    expect(r?.deleteId).toBeNull();
    expect(r?.renumber).toEqual([{ id: 'set-300-3-x', setNumber: 2 }]);
  });

  it('deletes a logged set and renumbers only logged sets that moved', () => {
    const r = planSetRemoval([set(1, true), set(2, true), set(3, true), set(4, false)], 2);
    expect(r?.sets.map(s => [s.setNumber, s.id])).toEqual([[1, 'set-100-1-x'], [2, 'set-300-3-x'], [3, 'pending-4']]);
    expect(r?.deleteId).toBe('set-200-2-x');
    expect(r?.renumber).toEqual([{ id: 'set-300-3-x', setNumber: 2 }]);
  });

  it('keeps the only set', () => {
    expect(planSetRemoval([set(1, true)], 1)).toBeNull();
  });

  it('ignores a set number that does not exist', () => {
    expect(planSetRemoval([set(1, false), set(2, false)], 5)).toBeNull();
  });
});
