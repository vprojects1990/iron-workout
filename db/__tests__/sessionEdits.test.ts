jest.mock('@/db', () => ({ db: {} }));

import { applySessionDiff, applySetRemoval } from '../sessionEdits';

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

  it('rolls back the delete if renumbering fails', () => {
    const { log, database } = fakeDb('update');
    expect(() => applySetRemoval('sess1', 'set-2', [{ id: 'set-3', setNumber: 2 }], database as never)).toThrow('SQLITE_ERROR');
    expect(log).toEqual(['begin', 'delete', 'rollback']);
  });
});
