jest.mock('@/db', () => ({ db: {} }));
jest.mock('@/db/queries', () => ({ fetchTemplateDetails: jest.fn() }));

import { applySplitEdit } from '../splitEdits';
import type { SplitEditPlan } from '@/utils/splitEdit';

function fakeDb(existingForDelete: string[] = [], failOn?: string) {
  const log: string[] = [];
  const chain = (op: string) => {
    const c: Record<string, unknown> = {};
    c.set = () => c;
    c.where = () => c;
    c.from = () => c;
    c.values = (v: { name: string }) => {
      log.push(`values:${v.name}`);
      return c;
    };
    c.all = () => existingForDelete.map(id => ({ id }));
    c.run = () => {
      if (op === failOn) throw new Error('SQLITE_ERROR');
      log.push(op);
    };
    return c;
  };
  const tx = { update: () => chain('update'), insert: () => chain('insert'), delete: () => chain('delete'), select: () => chain('select') };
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

const plan: SplitEditPlan = {
  split: { name: 'PPL', description: null },
  updates: [{ id: 'fri', name: 'Saturday - Lower B', dayOfWeek: 5, orderIndex: 3 }],
  inserts: [{ name: 'Sunday - Arms', dayOfWeek: 6, orderIndex: 4 }],
  deletes: ['tue'],
};

describe('applySplitEdit', () => {
  it('writes the split, day changes, new days and removals in one synchronous transaction', () => {
    const { log, database } = fakeDb(['tue']);
    applySplitEdit('split-1', plan, database as never);
    expect(log).toEqual(['begin', 'update', 'update', 'values:Sunday - Arms', 'insert', 'update', 'delete', 'delete', 'commit']);
  });

  it('only deletes days that belong to this split', () => {
    const { log, database } = fakeDb([]);
    applySplitEdit('split-1', { ...plan, split: null, updates: [], inserts: [] }, database as never);
    expect(log).toEqual(['begin', 'commit']);
  });

  it('never updates a split row for standalone workouts', () => {
    const { log, database } = fakeDb([]);
    applySplitEdit(null, { ...plan, inserts: [], deletes: [] }, database as never);
    expect(log).toEqual(['begin', 'update', 'commit']);
  });

  it('refuses an empty split id rather than creating days no list shows', () => {
    const { log, database } = fakeDb([]);
    expect(() => applySplitEdit('', plan, database as never)).toThrow('empty split id');
    expect(log).toEqual([]);
  });

  it('rolls everything back if a write fails', () => {
    const { log, database } = fakeDb(['tue'], 'insert');
    expect(() => applySplitEdit('split-1', plan, database as never)).toThrow('SQLITE_ERROR');
    expect(log[log.length - 1]).toBe('rollback');
  });
});
