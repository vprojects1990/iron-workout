import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  parseCsv,
  parseDuration,
  parseStrongDate,
  parseStrongCsv,
  resolveExercise,
  inferCustom,
  normaliseWeight,
  planStrongImport,
  applyStrongImport,
  StrongImportError,
  type LibraryExercise,
} from '@/utils/strongImport';
import { STRONG_EXERCISE_MAP } from '@/constants/strongExerciseMap';
import { EXERCISE_DATA } from '@/db/seed';
import { MUSCLE_LABELS, EQUIPMENT_LABELS } from '@/constants/Labels';
import { setLogs } from '@/db/schema';

jest.mock('@/db', () => ({ db: {} }));
jest.mock('expo-crypto', () => ({ randomUUID: jest.fn(() => 'uuid') }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));

const LIBRARY: LibraryExercise[] = EXERCISE_DATA.map(e => ({ ...e, isCustom: false }));

const HEADER = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,RPE';
const csv = (...lines: string[]) => [HEADER, ...lines].join('\n');

let n = 0;
const ids = () => `id${++n}`;

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, CRLF, a BOM and blank lines', () => {
    expect(parseCsv('﻿a,"b, c","say ""hi"""\r\n\r\n1,2,3\r\n')).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', '2', '3'],
    ]);
  });

  it('caps the row count', () => {
    expect(() => parseCsv('a\nb\nc\n', 2)).toThrow(StrongImportError);
  });
});

describe('parseDuration / parseStrongDate', () => {
  it('reads Strong durations', () => {
    expect(parseDuration('53m')).toBe(3180);
    expect(parseDuration('1h')).toBe(3600);
    expect(parseDuration('1h 10m')).toBe(4200);
    expect(parseDuration('145h')).toBe(522000);
    expect(parseDuration('')).toBeNull();
    expect(parseDuration('soon')).toBeNull();
  });

  it('reads local dates and rejects impossible ones', () => {
    const d = parseStrongDate('2024-07-16 09:46:01')!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2024, 6, 16, 9, 46]);
    expect(parseStrongDate('2024-02-31 10:00:00')).toBeNull();
    expect(parseStrongDate('yesterday')).toBeNull();
  });
});

describe('parseStrongCsv', () => {
  it('rejects a file that is not a Strong export', () => {
    expect(() => parseStrongCsv('id,name\n1,x')).toThrow(StrongImportError);
  });

  it('groups sets into workouts, attaches rest, keeps warm-ups marked, and skips typos and empty sets', () => {
    const data = parseStrongCsv(
      csv(
        '2024-07-16 09:46:01,"Upper ",53m,"Lat Pulldown (Cable)",W,30,10,0,0,',
        '2024-07-16 09:46:01,"Upper ",53m,"Lat Pulldown (Cable)",1,60,8,0,0,',
        '2024-07-16 09:46:01,"Upper ",53m,"Lat Pulldown (Cable)",Rest Timer,0,0,0,180.0,',
        '2024-07-16 09:46:01,"Upper ",53m,"Lat Pulldown (Cable)",2,60,88,0,0,',
        '2024-07-16 09:46:01,"Upper ",53m,"Lat Pulldown (Cable)",3,60,0,0,0,',
        '2024-07-16 09:46:01,"Upper ",53m,"Rear Delt ",1,20,12,0,0,',
        '2024-07-18 10:00:00,"Lower A",122h 6m,"Leg Press",1,100,8,0,0,'
      )
    );
    expect(data.skipped).toEqual({ typoReps: 1, badRows: 1 });
    expect(data.warmups).toBe(1);
    expect(data.workouts).toHaveLength(2);
    const [upper, lower] = data.workouts;
    expect(upper!.name).toBe('Upper');
    expect(upper!.durationSeconds).toBe(3180);
    expect(upper!.sets).toEqual([
      { exerciseName: 'Lat Pulldown (Cable)', weight: 30, reps: 10, restSeconds: null, isWarmup: true },
      { exerciseName: 'Lat Pulldown (Cable)', weight: 60, reps: 8, restSeconds: 180 },
      { exerciseName: 'Rear Delt', weight: 20, reps: 12, restSeconds: null },
    ]);
    // A timer left running for days isn't stored
    expect(lower!.durationSeconds).toBeNull();
  });

  it('counts rows with bad dates or numbers instead of failing', () => {
    const data = parseStrongCsv(csv('not a date,"Upper",1h,"Leg Press",1,100,8,0,0,', '2024-07-18 10:00:00,"Upper",1h,"Leg Press",1,abc,8,0,0,'));
    expect(data.workouts).toHaveLength(0);
    expect(data.skipped.badRows).toBe(2);
  });
});

describe('exercise mapping', () => {
  it('every built-in id in the map exists in the library, and every custom spec is valid', () => {
    const libIds = new Set(LIBRARY.map(e => e.id));
    for (const [name, entry] of Object.entries(STRONG_EXERCISE_MAP)) {
      if (typeof entry === 'string') {
        expect([name, libIds.has(entry)]).toEqual([name, true]);
      } else {
        expect(MUSCLE_LABELS[entry.primaryMuscle]).toBeDefined();
        expect(EQUIPMENT_LABELS[entry.equipment]).toBeDefined();
        expect(entry.name.length).toBeLessThanOrEqual(60);
      }
    }
  });

  it('uses the map, then a same-name exercise, then creates a custom one', () => {
    expect(resolveExercise('Lat Pulldown (Cable)', LIBRARY)).toEqual({ id: 'lat-pulldown' });
    expect(resolveExercise('  rear delt ', LIBRARY)).toEqual({ create: { name: 'Rear Delt Machine', primaryMuscle: 'shoulders', equipment: 'machine' } });
    expect(resolveExercise('Leg Press', LIBRARY)).toEqual({ id: 'leg-press' });
    const mine: LibraryExercise = { id: 'custom-1', name: 'Rear Delt Machine', primaryMuscle: 'shoulders', equipment: 'machine', isCustom: true };
    expect(resolveExercise('Rear Delt', [...LIBRARY, mine])).toEqual({ id: 'custom-1' });
  });

  it('finds a built-in named equipment-first', () => {
    expect(resolveExercise('Romanian Deadlift (Dumbbell)', LIBRARY)).toEqual({ id: 'romanian-deadlift-dumbbell' });
  });

  it('infers unknown exercises from "Name (Equipment)"', () => {
    expect(inferCustom('Pec Deck (Machine)')).toEqual({ name: 'Pec Deck Machine', primaryMuscle: 'chest', equipment: 'machine' });
    expect(inferCustom('Nordic Leg Curl')).toEqual({ name: 'Nordic Leg Curl', primaryMuscle: 'hamstrings', equipment: 'machine' });
    expect(inferCustom('Zottman Curl (Dumbbell)').primaryMuscle).toBe('biceps');
  });
});

describe('normaliseWeight', () => {
  it('lands pound entries on the value Iron Workout stores, and leaves kg entries alone', () => {
    expect(normaliseWeight(68.04)).toBe(68.039); // 150 lb
    expect(normaliseWeight(63.5)).toBe(63.5); // could be kg: left alone, progression compares within 0.1 kg
    expect(normaliseWeight(61.23)).toBe(61.235); // 135 lb
    expect(normaliseWeight(60)).toBe(60);
    expect(normaliseWeight(62.5)).toBe(62.5);
    expect(normaliseWeight(37.777)).toBe(37.78);
  });
});

describe('hostile input', () => {
  it('does not trip over prototype names', () => {
    expect(resolveExercise('__proto__', LIBRARY)).toEqual({ create: expect.objectContaining({ name: '__proto__' }) });
    expect(resolveExercise('constructor', LIBRARY)).toEqual({ create: expect.objectContaining({ name: 'Constructor' }) });
  });

  it('rejects dates before 2000 or in the future, and strips invisible characters', () => {
    expect(parseStrongDate('1999-12-31 10:00:00')).toBeNull();
    expect(parseStrongDate('9999-12-31 10:00:00')).toBeNull();
    const data = parseStrongCsv(csv('2024-07-16 09:46:01,"Up\u202Eper",1h,"Leg\u200B Press",1,100,8,0,0,'.replace(/\\u202E/, '\u202E').replace(/\\u200B/, '\u200B')));
    expect(data.workouts[0]!.name).toBe('Upper');
    expect(data.workouts[0]!.sets[0]!.exerciseName).toBe('Leg Press');
  });

  it('rejects rows with too many columns or huge fields', () => {
    expect(() => parseCsv('a,'.repeat(100))).toThrow(StrongImportError);
    expect(() => parseCsv('x'.repeat(2000))).toThrow(StrongImportError);
  });

  it('keeps set numbers within what a backup restore accepts', () => {
    const lines = Array.from({ length: 120 }, (_, i) => `2024-07-16 09:46:01,"Upper",1h,"Leg Press",${i + 1},100,8,0,0,`);
    const plan = planStrongImport(parseStrongCsv(csv(...lines)), [], LIBRARY, ids);
    expect(plan.sets).toHaveLength(100);
    expect(Math.max(...plan.sets.map(s => s.setNumber))).toBe(100);
  });

  it('caps how many new exercises one file can add', () => {
    const lines = Array.from({ length: 501 }, (_, i) => `2024-07-16 09:46:01,"Upper",1h,"Thing ${i}",1,10,8,0,0,`);
    expect(() => planStrongImport(parseStrongCsv(csv(...lines)), [], LIBRARY, ids)).toThrow('too many different exercises');
  });
});

describe('planStrongImport', () => {
  const data = () =>
    parseStrongCsv(
      csv(
        '2024-07-16 09:46:01,"Upper",53m,"Lat Pulldown (Cable)",1,60,8,0,0,',
        '2024-07-16 09:46:01,"Upper",53m,"Lat Pulldown (Cable)",2,60,7,0,0,',
        '2024-07-16 09:46:01,"Upper",53m,"Rear Delt",1,20,12,0,0,',
        '2024-07-18 10:00:00,"Lower",1h,"Rear Delt",1,20,12,0,0,',
        '2024-07-20 10:00:00,"Lower",1h,"Leg Press",1,100,8,0,0,'
      )
    );

  it('builds sessions and numbered sets, and creates each custom exercise once', () => {
    n = 0;
    const plan = planStrongImport(data(), [], LIBRARY, ids);
    expect(plan.sessions).toHaveLength(3);
    expect(plan.exercises.map(e => e.name)).toEqual(['Rear Delt Machine']);
    expect(plan.sets.map(s => [s.exerciseId, s.setNumber])).toEqual([
      ['lat-pulldown', 1],
      ['lat-pulldown', 2],
      [plan.exercises[0]!.id, 1],
      [plan.exercises[0]!.id, 1],
      ['leg-press', 1],
    ]);
    const first = plan.sessions[0]!;
    expect(first.templateId).toBeNull();
    expect((first.completedAt as Date).getTime() - (first.startedAt as Date).getTime()).toBe(3180 * 1000);
    expect(plan.summary).toMatchObject({ workouts: 3, sets: 5, alreadyInApp: 0, newExercises: ['Rear Delt Machine'] });
  });

  it('skips days already logged in Iron Workout, so a re-import adds nothing', () => {
    // An Iron Workout session finishing at 1am on the 19th belongs to the 18th
    const once = planStrongImport(data(), [new Date(2024, 6, 19, 1, 0)], LIBRARY, ids);
    expect(once.summary.workouts).toBe(2);
    expect(once.summary.alreadyInApp).toBe(1);
    const again = planStrongImport(data(), once.sessions.map(s => s.startedAt as Date).concat(new Date(2024, 6, 18, 12)), LIBRARY, ids);
    expect(again.summary.workouts).toBe(0);
    expect(again.sets).toHaveLength(0);
  });
});

describe('applyStrongImport', () => {
  function fakeDb(failOn?: unknown) {
    const log: string[] = [];
    const chain = (table: unknown) => {
      const c = {
        values: () => c,
        run: () => {
          if (table === failOn) throw new Error('UNIQUE constraint failed');
          log.push('insert');
        },
      };
      return c;
    };
    const tx = { insert: (t: unknown) => chain(t) };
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

  const plan = () =>
    planStrongImport(parseStrongCsv(csv('2024-07-16 09:46:01,"Upper",53m,"Rear Delt",1,20,12,0,0,')), [], LIBRARY, ids);

  it('inserts synchronously inside one transaction', () => {
    const { database, log } = fakeDb();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    applyStrongImport(plan(), database as any);
    expect(log).toEqual(['begin', 'insert', 'insert', 'insert', 'commit']);
  });

  it('rolls back when an insert fails', () => {
    const { database, log } = fakeDb(setLogs);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(() => applyStrongImport(plan(), database as any)).toThrow('UNIQUE');
    expect(log[log.length - 1]).toBe('rollback');
  });
});

// The owner's real export, when it is on this machine (skipped elsewhere)
const REAL = path.join(os.homedir(), 'Downloads', 'strong_workouts.csv');
const real = fs.existsSync(REAL) ? describe : describe.skip;
real('the real Strong export', () => {
  it('imports every workout and maps every exercise', () => {
    const data = parseStrongCsv(fs.readFileSync(REAL, 'utf8'));
    expect(data.workouts.length).toBe(476);
    expect(data.warmups).toBe(7);
    expect(data.skipped.typoReps).toBe(3);
    const plan = planStrongImport(data, [], LIBRARY, ids);
    expect(plan.summary.workouts).toBe(data.workouts.length);
    // 5,209 set rows, minus 3 typo reps; the 7 warm-ups come across marked as warm-ups
    expect(plan.sets.length).toBe(5209 - 3);
    expect(plan.summary.warmups).toBe(7);
    // Every Strong exercise name is in the explicit map
    const unmapped = [...new Set(data.workouts.flatMap(w => w.sets.map(s => s.exerciseName.toLowerCase())))].filter(k => !(k in STRONG_EXERCISE_MAP));
    expect(unmapped).toEqual([]);
    expect(plan.sets.filter(s => s.restSeconds !== null).length).toBeGreaterThan(1000);
  });
});
