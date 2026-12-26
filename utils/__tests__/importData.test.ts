import { parseBackup, restoreBackup, BackupError } from '@/utils/importData';
import { setLogs } from '@/db/schema';

jest.mock('@/db', () => ({ db: {} }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('@/utils/mealImage', () => ({ deleteMealPhoto: jest.fn() }));

const known = new Set(['bench-press-barbell', 'squat-barbell']);

function backup(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    exportVersion: 1,
    exportedAt: '2026-11-28T10:00:00.000Z',
    appVersion: '1.4.1',
    data: {
      workoutSplits: [{ id: 'ul', name: 'Upper / Lower', description: null, createdAt: '2026-11-01T10:00:00.000Z' }],
      workoutTemplates: [{ id: 'ua', splitId: 'ul', name: 'Upper A', type: 'upper', orderIndex: 0, dayOfWeek: 0, createdAt: '2026-11-01T10:00:00.000Z' }],
      templateExercises: [
        { id: 'te1', templateId: 'ua', exerciseId: 'bench-press-barbell', orderIndex: 0, targetRepMin: null, targetRepMax: 12, targetSets: null },
        { id: 'te2', templateId: 'ua', exerciseId: 'gone-exercise', orderIndex: 1, targetRepMin: null, targetRepMax: null, targetSets: null },
      ],
      customExercises: [{ id: 'my-curl', name: 'My Curl', primaryMuscle: 'biceps', secondaryMuscles: null, equipment: 'dumbbell', isCustom: true }],
      workoutSessions: [{ id: 's1', templateId: 'ua', templateName: 'Upper A', startedAt: '2026-11-23T18:00:00.000Z', completedAt: '2026-11-23T19:00:00.000Z', durationSeconds: 3600 }],
      setLogs: [
        { id: 'l1', sessionId: 's1', exerciseId: 'bench-press-barbell', setNumber: 1, reps: 8, weight: 80, restSeconds: 90 },
        { id: 'l2', sessionId: 's1', exerciseId: 'my-curl', setNumber: 1, reps: 12, weight: 14, restSeconds: null },
        { id: 'l3', sessionId: 'missing', exerciseId: 'bench-press-barbell', setNumber: 1, reps: 8, weight: 80, restSeconds: null },
      ],
      mealTargets: [{ id: 'default', calories: 2400, protein: 160, carbs: 250, fat: 70, updatedAt: '2026-11-01T10:00:00.000Z' }],
      mealLogs: [{ id: 'm1', date: '2026-11-28', name: 'Oats', calories: 450, protein: 35, carbs: 55, fat: 9, photoFilename: 'meal_1.jpg', createdAt: '2026-11-28T08:00:00.000Z' }],
      userSettings: [{ weightUnit: 'lbs', defaultRestSeconds: 120, theme: 'dark' }],
      ...overrides,
    },
  });
}

describe('parseBackup', () => {
  it('parses an export and converts dates', () => {
    const b = parseBackup(backup(), known);
    expect(b.sessions[0].startedAt).toBeInstanceOf(Date);
    expect(b.sessions[0].completedAt?.toISOString()).toBe('2026-11-23T19:00:00.000Z');
    expect(b.meals[0]).toMatchObject({ name: 'Oats', photoFilename: null });
    expect(b.settings).toEqual({ weightUnit: 'lbs', defaultRestSeconds: 120, theme: 'dark' });
    expect(b.exportedAt?.toISOString()).toBe('2026-11-28T10:00:00.000Z');
  });

  it('keeps sets for custom exercises and drops rows that point nowhere', () => {
    const b = parseBackup(backup(), known);
    expect(b.setLogs.map(l => l.id)).toEqual(['l1', 'l2']);
    expect(b.templateExercises.map(t => t.id)).toEqual(['te1']);
    expect(b.skipped).toBe(2);
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('not json', known)).toThrow(BackupError);
    expect(() => parseBackup(JSON.stringify({ hello: 'world' }), known)).toThrow('isn’t an Iron Workout backup');
  });

  it('explains a backup from a newer app version', () => {
    expect(() => parseBackup(JSON.stringify({ exportVersion: 2, data: {} }), known)).toThrow('newer version');
  });

  it('rejects malformed rows instead of importing them', () => {
    expect(() => parseBackup(backup({ setLogs: [{ id: 'x', sessionId: 's1', exerciseId: 'bench-press-barbell', setNumber: 1, reps: 'eight', weight: 80 }] }), known))
      .toThrow('invalid set entry');
    expect(() => parseBackup(backup({ mealLogs: [{ id: 'm', date: '28/11/2026', name: 'x', calories: 1, protein: 1, carbs: 1, fat: 1, createdAt: '2026-11-28T08:00:00.000Z' }] }), known))
      .toThrow('invalid meal entry');
  });

  it('restores effort and warm-up flags, defaults them for older backups, and rejects bad values', () => {
    const base = { sessionId: 's1', exerciseId: 'bench-press-barbell', setNumber: 1, reps: 8, weight: 80, restSeconds: null };
    const b = parseBackup(backup({ setLogs: [{ id: 'a', ...base, rir: 2, isWarmup: true }, { id: 'b', ...base, setNumber: 2 }] }), known);
    expect(b.setLogs.map(l => [l.rir, l.isWarmup])).toEqual([[2, true], [null, false]]);
    expect(() => parseBackup(backup({ setLogs: [{ id: 'c', ...base, rir: 7 }] }), known)).toThrow('invalid set entry');
    expect(() => parseBackup(backup({ setLogs: [{ id: 'd', ...base, isWarmup: 'yes' }] }), known)).toThrow('invalid set entry');
  });

  it('falls back to safe settings values', () => {
    const b = parseBackup(backup({ userSettings: [{ weightUnit: 'stone', defaultRestSeconds: -5, theme: 'neon' }] }), known);
    expect(b.settings).toEqual({ weightUnit: 'kg', defaultRestSeconds: 90, theme: 'system' });
  });

  it('skips unfinished sessions and their sets', () => {
    const b = parseBackup(backup({
      workoutSessions: [
        { id: 's1', templateId: 'ua', templateName: 'Upper A', startedAt: '2026-11-23T18:00:00.000Z', completedAt: '2026-11-23T19:00:00.000Z', durationSeconds: 3600 },
        { id: 's2', templateId: 'ua', templateName: 'Upper A', startedAt: '2026-11-28T18:00:00.000Z', completedAt: null, durationSeconds: null },
      ],
      setLogs: [{ id: 'l9', sessionId: 's2', exerciseId: 'bench-press-barbell', setNumber: 1, reps: 8, weight: 80, restSeconds: null }],
    }), known);
    expect(b.sessions.map(s => s.id)).toEqual(['s1']);
    expect(b.setLogs).toHaveLength(0);
  });

  it('restores exercises created in the app (custom-<uuid> ids) with their sets and template rows', () => {
    const id = 'custom-1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed';
    const b = parseBackup(
      backup({
        customExercises: [{ id, name: 'Landmine Press', primaryMuscle: 'shoulders', secondaryMuscles: null, equipment: 'barbell', isCustom: true }],
        templateExercises: [{ id: 'te9', templateId: 'ua', exerciseId: id, orderIndex: 0, targetRepMin: null, targetRepMax: null, targetSets: null }],
        setLogs: [{ id: 'l9', sessionId: 's1', exerciseId: id, setNumber: 1, reps: 10, weight: 40, restSeconds: null }],
      }),
      known
    );
    expect(b.customExercises).toEqual([
      { id, name: 'Landmine Press', primaryMuscle: 'shoulders', secondaryMuscles: null, equipment: 'barbell', isCustom: true },
    ]);
    expect(b.templateExercises.map(t => t.id)).toEqual(['te9']);
    expect(b.setLogs.map(l => l.id)).toEqual(['l9']);
  });

  it('reads remembered exercise preferences, dropping unknown exercises and values', () => {
    const b = parseBackup(
      backup({
        exercisePreferences: [
          { exerciseId: 'bench-press-barbell', restSeconds: 120, weightUnit: 'lbs' },
          { exerciseId: 'my-curl', restSeconds: 45, weightUnit: 'stone' },
          { exerciseId: 'squat-barbell', restSeconds: 180, weightUnit: null },
          { exerciseId: 'gone-exercise', restSeconds: 90, weightUnit: 'kg' },
        ],
      }),
      known
    );
    expect(b.exercisePreferences).toEqual([
      { exerciseId: 'bench-press-barbell', restSeconds: 120, weightUnit: 'lbs' },
      { exerciseId: 'squat-barbell', restSeconds: 180, weightUnit: null },
    ]);
  });

  it('restores older backups without exercise preferences', () => {
    expect(parseBackup(backup(), known).exercisePreferences).toEqual([]);
  });

  it('rejects the same exercise preference twice', () => {
    const pref = { exerciseId: 'bench-press-barbell', restSeconds: 120, weightUnit: null };
    expect(() => parseBackup(backup({ exercisePreferences: [pref, pref] }), known)).toThrow('same exercise preference twice');
  });

  it('never lets a backup overwrite a built-in exercise', () => {
    const b = parseBackup(
      backup({ customExercises: [{ id: 'bench-press-barbell', name: 'Hacked', primaryMuscle: 'chest', secondaryMuscles: null, equipment: 'barbell' }] }),
      known,
      new Set(['bench-press-barbell'])
    );
    expect(b.customExercises).toHaveLength(0);
  });

  it('rejects duplicate ids and non-integer counts', () => {
    const s1 = { id: 's1', templateId: null, templateName: 'A', startedAt: '2026-11-23T18:00:00.000Z', completedAt: '2026-11-23T19:00:00.000Z', durationSeconds: 1 };
    expect(() => parseBackup(backup({ workoutSessions: [s1, s1], setLogs: [] }), known)).toThrow('same session twice');
    expect(() => parseBackup(backup({ setLogs: [{ id: 'x', sessionId: 's1', exerciseId: 'bench-press-barbell', setNumber: 1, reps: 8.5, weight: 80 }] }), known))
      .toThrow('invalid set entry');
    expect(() => parseBackup(backup({ workoutTemplates: [{ id: 'ua', splitId: null, name: 'A', type: 'upper', orderIndex: 0, dayOfWeek: 9, createdAt: '2026-11-01T10:00:00.000Z' }] }), known))
      .toThrow('invalid workout entry');
  });
});

describe('restoreBackup', () => {
  // A fake database that behaves like drizzle's synchronous expo-sqlite transaction
  function fakeDb(failOn?: unknown) {
    const log: string[] = [];
    const chain = (label: string, table: unknown) => {
      const c = {
        values: () => c,
        onConflictDoUpdate: () => c,
        run: () => {
          if (table === failOn) throw new Error('UNIQUE constraint failed');
          log.push(label);
        },
      };
      return c;
    };
    const tx = {
      delete: (t: unknown) => chain('delete', t),
      insert: (t: unknown) => chain('insert', t),
    };
    const database = {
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
    };
    return { database, log };
  }

  it('runs every statement synchronously inside one transaction', () => {
    const { database, log } = fakeDb();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    restoreBackup(parseBackup(backup(), known), database as any);
    expect(log[0]).toBe('begin');
    expect(log[log.length - 1]).toBe('commit');
    expect(log).not.toContain('rollback');
  });

  it('rolls back everything when an insert fails', () => {
    const { database, log } = fakeDb(setLogs);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(() => restoreBackup(parseBackup(backup(), known), database as any)).toThrow('UNIQUE');
    expect(log[log.length - 1]).toBe('rollback');
    expect(log).not.toContain('commit');
  });
});

it('restores a favourite with no rest or weight overrides', () => {
  const result = parseBackup(backup({ exercisePreferences: [{ exerciseId: 'bench-press-barbell', favourite: true }] }), known);
  expect(result.exercisePreferences).toEqual([{ exerciseId: 'bench-press-barbell', favourite: true, restSeconds: null, weightUnit: null }]);
});

it('preserves saved preferences and body metrics when importing a backup', () => {
  const personalisation = JSON.stringify({ currentKg: 75, weeklyKg: -0.25, haptics: false });
  const parsed = parseBackup(backup({ userSettings: [{ personalisation, defaultRestSeconds: 75 }] }), known);
  expect(JSON.parse(parsed.settings!.personalisation!)).toMatchObject({ currentKg: 75, weeklyKg: -0.25, haptics: false });
  expect(parsed.settings?.defaultRestSeconds).toBe(75);
});
