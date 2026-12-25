// Drizzle's expo-sqlite transactions are synchronous: an async callback commits at its first
// await and can't roll back. These tests run the mutation helpers against a fake database
// that behaves the same way and fails if a callback returns a promise.

const mockLog: string[] = [];
let mockFailOnTable: string | null = null;

function mockChain(kind: string, table: { _name?: string }) {
  const c: Record<string, unknown> = {};
  const self = () => c;
  for (const m of ['where', 'set', 'values', 'from', 'onConflictDoUpdate']) c[m] = self;
  c.run = () => {
    if (mockFailOnTable && table._name === mockFailOnTable) throw new Error('constraint failed');
    mockLog.push(`${kind}:${table._name}`);
  };
  c.all = () => {
    mockLog.push(`select`);
    return [{ id: 't1' }, { id: 't2' }];
  };
  return c;
}

jest.mock('@/db', () => {
  const tx = {
    update: (t: { _name?: string }) => mockChain('update', t),
    delete: (t: { _name?: string }) => mockChain('delete', t),
    insert: (t: { _name?: string }) => mockChain('insert', t),
    select: () => ({ from: (t: { _name?: string }) => mockChain('select', t) }),
  };
  return {
    db: {
      transaction: (cb: (t: typeof tx) => unknown) => {
        mockLog.push('begin');
        try {
          const r = cb(tx);
          if (r instanceof Promise) throw new Error('async transaction callback');
          mockLog.push('commit');
          return r;
        } catch (e) {
          mockLog.push('rollback');
          throw e;
        }
      },
    },
  };
});

jest.mock('@/db/schema', () => {
  const t = (name: string) => new Proxy({ _name: name }, { get: (o, k) => (k === '_name' ? name : `${name}.${String(k)}`) });
  return {
    workoutSplits: t('workout_splits'),
    workoutTemplates: t('workout_templates'),
    templateExercises: t('template_exercises'),
    workoutSessions: t('workout_sessions'),
    setLogs: t('set_logs'),
    exercises: t('exercises'),
  };
});

jest.mock('@/db/queries', () => ({}));

import { useHistoryMutations } from '@/hooks/useWorkoutHistory';
import { useWorkoutMutations } from '@/hooks/useWorkoutTemplates';

beforeEach(() => {
  mockLog.length = 0;
  mockFailOnTable = null;
});

describe('synchronous transactions', () => {
  it('deletes a session and its sets in one committed transaction', async () => {
    await useHistoryMutations().deleteWorkoutSession('s1');
    expect(mockLog).toEqual(['begin', 'delete:set_logs', 'delete:workout_sessions', 'commit']);
  });

  it('deletes a split, its templates and their exercises atomically', async () => {
    await useWorkoutMutations().deleteWorkoutSplit('split1');
    expect(mockLog).toEqual(['begin', 'select', 'update:workout_sessions', 'delete:template_exercises', 'delete:workout_templates', 'delete:workout_splits', 'commit']);
  });

  it('rolls back a failed delete and reports the error', async () => {
    mockFailOnTable = 'workout_templates';
    await expect(useWorkoutMutations().deleteWorkoutTemplate('t1')).rejects.toThrow('constraint failed');
    expect(mockLog[mockLog.length - 1]).toBe('rollback');
    expect(mockLog).not.toContain('commit');
  });

  it('creates a split with its templates and exercises in one transaction', async () => {
    await useWorkoutMutations().createFullSplit(
      'Upper / Lower',
      undefined,
      [{ id: 'd1', dayOfWeek: 0, suffix: 'Upper', displayName: 'Upper A' }],
      new Map([['d1', [{ exerciseId: 'bench' }]]])
    );
    expect(mockLog).toEqual(['begin', 'insert:workout_splits', 'insert:workout_templates', 'insert:template_exercises', 'commit']);
  });

  it('replaces template exercises atomically', async () => {
    await useWorkoutMutations().replaceTemplateExercises('t1', [{ exerciseId: 'a' }, { exerciseId: 'b' }]);
    expect(mockLog).toEqual(['begin', 'delete:template_exercises', 'insert:template_exercises', 'insert:template_exercises', 'commit']);
  });
});
