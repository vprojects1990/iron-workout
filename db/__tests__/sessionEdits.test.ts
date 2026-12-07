jest.mock('@/db', () => ({ db: {} }));

import { applySessionDiff, applySetRemoval, applySetRestore, applySetUpdate, applyExerciseSwaps, applySetMeta } from '../sessionEdits';

const savedRow = { id: 'set-2', sessionId: 'sess1', exerciseId: 'ex1', setNumber: 2, reps: 8, weight: 60, restSeconds: 90, rir: 2, isWarmup: false };

function fakeDb(failOn?: string) {
  const log: string[] = [];
  const chain = (op: string) => {
    const c: Record<string, unknown> = {};
    c.where = () => c;
    c.set = () => c;
    c.values = (v: { exerciseId: string; setNumber: number }) => {
      log.push(`values:${v.exerciseId}#${v.setNumber}`);
      return c;
    };
    c.run = () => {
      if (op === failOn) throw new Error('SQLITE_ERROR');
      log.push(op);
    };
    c.returning = () => c;
    c.all = () => {
      if (op === failOn) throw new Error('SQLITE_ERROR');
      log.push(op);
      return op === 'delete' ? [savedRow] : [];
    };
    return c;
  };
  const tx = { delete: () => chain('delete'), update: () => chain('update'), insert: () => chain('insert') };
  return {
    log,
    database: {
      transaction: (cb: (t: typeof tx) => unknown) => {
        log.push('begin');
        try {
          const r = cb(tx);
          if (r instanceof Promise) throw new Error('async transaction callback');
          log.push('commit');
          return r;
        } catch (e) {
          log.push('rollback');
          throw e;
        }
      },
    },
  };
}

const diff = {
  deletes: ['a1'],
  updates: [{ id: 'a2', setNumber: 1, weight: 82.5, reps: 8 }],
  inserts: [{ exerciseId: 'row', setNumber: 2, weight: 60, reps: 10 }],
};

describe('applySessionDiff', () => {
  it('applies deletes, updates and inserts in one synchronous transaction', () => {
    const { log, database } = fakeDb();
    applySessionDiff('sess1', diff, database as never);
    expect(log).toEqual(['begin', 'delete', 'update', 'values:row#2', 'insert', 'commit']);
  });

  it('rolls everything back if any statement fails', () => {
    const { log, database } = fakeDb('insert');
    expect(() => applySessionDiff('sess1', diff, database as never)).toThrow('SQLITE_ERROR');
    expect(log[log.length - 1]).toBe('rollback');
  });
});

describe('applySetRemoval', () => {
  it('deletes the set then renumbers each moved row, in one synchronous transaction', () => {
    const { log, database } = fakeDb();
    applySetRemoval('sess1', 'set-2', [{ id: 'set-3', setNumber: 2 }, { id: 'set-4', setNumber: 3 }], database as never);
    expect(log).toEqual(['begin', 'delete', 'update', 'update', 'commit']);
  });

  it('only renumbers when the removed set was not logged', () => {
    const { log, database } = fakeDb();
    applySetRemoval('sess1', null, [{ id: 'set-3', setNumber: 2 }], database as never);
    expect(log).toEqual(['begin', 'update', 'commit']);
  });

  it('returns the deleted row as saved, so Undo can put it back', () => {
    const { database } = fakeDb();
    expect(applySetRemoval('sess1', 'set-2', [], database as never)).toEqual(savedRow);
  });

  it('returns null when no logged set was deleted', () => {
    const { database } = fakeDb();
    expect(applySetRemoval('sess1', null, [{ id: 'set-3', setNumber: 2 }], database as never)).toBeNull();
  });

  it('rolls back the delete if renumbering fails', () => {
    const { log, database } = fakeDb('update');
    expect(() => applySetRemoval('sess1', 'set-2', [{ id: 'set-3', setNumber: 2 }], database as never)).toThrow('SQLITE_ERROR');
    expect(log).toEqual(['begin', 'delete', 'rollback']);
  });
});

describe('applySetRestore', () => {
  it('re-inserts the row unchanged then puts the old numbers back, in one transaction', () => {
    const { log, database } = fakeDb();
    applySetRestore('sess1', savedRow, [{ id: 'set-3', setNumber: 3 }], database as never);
    expect(log).toEqual(['begin', 'values:ex1#2', 'insert', 'update', 'commit']);
  });

  it('only renumbers when the removed set was never logged', () => {
    const { log, database } = fakeDb();
    applySetRestore('sess1', null, [{ id: 'set-3', setNumber: 3 }], database as never);
    expect(log).toEqual(['begin', 'update', 'commit']);
  });

  it('rolls back the insert if renumbering fails', () => {
    const { log, database } = fakeDb('update');
    expect(() => applySetRestore('sess1', savedRow, [{ id: 'set-3', setNumber: 3 }], database as never)).toThrow('SQLITE_ERROR');
    expect(log).toEqual(['begin', 'values:ex1#2', 'insert', 'rollback']);
  });

  it('refuses a row from another workout without touching the database', () => {
    const { log, database } = fakeDb();
    expect(() => applySetRestore('other', savedRow, [], database as never)).toThrow('another workout');
    expect(log).toEqual([]);
  });
});

describe('applySetUpdate', () => {
  it('updates the one row in a synchronous transaction', () => {
    const { log, database } = fakeDb();
    applySetUpdate('sess1', 'set-2', 82.5, 6, database as never);
    expect(log).toEqual(['begin', 'update', 'commit']);
  });

  it('rolls back and throws when the write fails', () => {
    const { log, database } = fakeDb('update');
    expect(() => applySetUpdate('sess1', 'set-2', 82.5, 6, database as never)).toThrow('SQLITE_ERROR');
    expect(log).toEqual(['begin', 'rollback']);
  });

  it('throws when no row matched, so the screen is put back', () => {
    const database = {
      transaction: (cb: (tx: unknown) => void) =>
        cb({ update: () => ({ set: () => ({ where: () => ({ run: () => ({ changes: 0 }) }) }) }) }),
    };
    expect(() => applySetUpdate('sess1', 'gone', 82.5, 6, database as never)).toThrow('set not found');
  });
});

describe('applySetMeta', () => {
  const capture = (changes = 1) => {
    const calls: unknown[] = [];
    const database = {
      transaction: (cb: (tx: unknown) => void) =>
        cb({ update: () => ({ set: (v: unknown) => (calls.push(v), { where: () => ({ run: () => ({ changes }) }) }) }) }),
    };
    return { calls, database };
  };

  it('saves only the fields given', () => {
    const a = capture();
    applySetMeta('sess1', 'set-2', { rir: 1 }, a.database as never);
    expect(a.calls).toEqual([{ rir: 1 }]);
    const b = capture();
    applySetMeta('sess1', 'set-2', { isWarmup: true, rir: null }, b.database as never);
    expect(b.calls).toEqual([{ isWarmup: true, rir: null }]);
  });

  it('does nothing with nothing to save, and throws when no row matched', () => {
    const a = capture();
    applySetMeta('sess1', 'set-2', {}, a.database as never);
    expect(a.calls).toEqual([]);
    expect(() => applySetMeta('sess1', 'gone', { rir: 2 }, capture(0).database as never)).toThrow('set not found');
  });

  it('rolls back when the write fails', () => {
    const { log, database } = fakeDb('update');
    expect(() => applySetMeta('sess1', 'set-2', { rir: 2 }, database as never)).toThrow('SQLITE_ERROR');
    expect(log).toEqual(['begin', 'rollback']);
  });
});

describe('applyExerciseSwaps', () => {
  function fakeUpdate() {
    const calls: unknown[] = [];
    const chain = { set: (v: unknown) => (calls.push(v), chain), where: () => chain, run: () => calls.push('run') };
    return { calls, database: { update: () => chain } as any };
  }
  it('saves the swaps as JSON', () => {
    const { calls, database } = fakeUpdate();
    applyExerciseSwaps('s1', { a: 'b' }, database);
    expect(calls).toEqual([{ exerciseSwaps: '{"a":"b"}' }, 'run']);
  });
  it('clears the column when nothing is swapped', () => {
    const { calls, database } = fakeUpdate();
    applyExerciseSwaps('s1', {}, database);
    expect(calls).toEqual([{ exerciseSwaps: null }, 'run']);
  });
});

