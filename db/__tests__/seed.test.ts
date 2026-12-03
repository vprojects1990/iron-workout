jest.mock('@/db', () => ({ db: {} }));

import { missingExercises, seedExercises } from '../seed';

function fakeDb(existing: string[], failWrites = false) {
  const inserted: string[] = [];
  let transactions = 0;
  const database = {
    select: () => ({ from: async () => existing.map(id => ({ id })) }),
    transaction: (cb: (tx: unknown) => unknown) => {
      transactions += 1;
      const r = cb({
        insert: () => ({
          values: (v: { id: string }) => ({ onConflictDoNothing: () => ({ run: () => {
            if (failWrites) throw new Error('SQLITE_FULL');
            inserted.push(v.id);
          } }) }),
        }),
      });
      if (r instanceof Promise) throw new Error('async transaction callback');
    },
  };
  return { database, inserted, transactions: () => transactions };
}

describe('missingExercises', () => {
  it('returns only the ids not in the database, in order', () => {
    const data = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(missingExercises(['b', 'custom-1'], data)).toEqual([{ id: 'a' }, { id: 'c' }]);
  });
});

describe('seedExercises', () => {
  it('writes nothing when every built-in exercise is there', async () => {
    const first = fakeDb([]);
    await seedExercises(first.database as never);
    const all = first.inserted;
    expect(all.length).toBeGreaterThan(100);

    const again = fakeDb(all);
    await seedExercises(again.database as never);
    expect(again.transactions()).toBe(0);
    expect(again.inserted).toEqual([]);
  });

  it('lets a failed write throw, so start-up shows the database error', async () => {
    const broken = fakeDb([], true);
    await expect(seedExercises(broken.database as never)).rejects.toThrow('SQLITE_FULL');
  });

  it('adds only the missing ones, in one transaction', async () => {
    const first = fakeDb([]);
    await seedExercises(first.database as never);
    const [, ...rest] = first.inserted;

    const partial = fakeDb(rest);
    await seedExercises(partial.database as never);
    expect(partial.transactions()).toBe(1);
    expect(partial.inserted).toEqual([first.inserted[0]]);
  });
});
