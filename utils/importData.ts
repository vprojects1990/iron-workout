import { decodePreferences } from './personalisation';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { db } from '@/db';
import {
  workoutSplits,
  workoutTemplates,
  templateExercises,
  exercises,
  workoutSessions,
  setLogs,
  mealTargets,
  mealLogs,
  userSettings,
  exercisePreferences,
} from '@/db/schema';
import { eq, isNotNull } from 'drizzle-orm';
import { REST_OPTIONS } from '@/constants/Training';
import { deleteMealPhoto } from '@/utils/mealImage';
import { logError } from '@/utils/errorLog';

/** Thrown with a message that is safe to show the user as-is. */
export class BackupError extends Error {}

const SUPPORTED_VERSION = 1;
const MAX_BACKUP_BYTES = 20 * 1024 * 1024;
const MAX_ROWS_PER_TABLE = 200_000;
// 100 rows per INSERT keeps the widest table (meal_logs, 9 columns) at 900 bound
// variables, under SQLite's historical 999-variable limit.
const INSERT_CHUNK = 100;

type Row = Record<string, unknown>;

// ---------------------------------------------------------------------------
// Field readers: every value is type- and range-checked; dates arrive as ISO strings
// ---------------------------------------------------------------------------

const invalid = (table: string) => new BackupError(`The backup has an invalid ${table} entry.`);

function str(row: Row, key: string, table: string, maxLength = 500): string {
  const v = row[key];
  if (typeof v !== 'string' || v.length === 0 || v.length > maxLength) throw invalid(table);
  return v;
}
function optStr(row: Row, key: string, table: string, maxLength = 2000): string | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string' || v.length > maxLength) throw invalid(table);
  return v;
}
function num(row: Row, key: string, table: string, min: number, max: number): number {
  const v = row[key];
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw invalid(table);
  return v;
}
function int(row: Row, key: string, table: string, min: number, max: number): number {
  const v = num(row, key, table, min, max);
  if (!Number.isInteger(v)) throw invalid(table);
  return v;
}
function optInt(row: Row, key: string, table: string, min: number, max: number): number | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  return int(row, key, table, min, max);
}
/** An optional true/false (older backups don't have it); stored as 0/1 by some exports. */
function optBool(row: Row, key: string, table: string): boolean {
  const v = row[key];
  if (v === null || v === undefined) return false;
  if (v === true || v === 1) return true;
  if (v === false || v === 0) return false;
  throw invalid(table);
}
function date(row: Row, key: string, table: string): Date {
  const v = row[key];
  const d = typeof v === 'string' || typeof v === 'number' ? new Date(v) : null;
  if (!d || isNaN(d.getTime())) throw invalid(table);
  return d;
}
function optDate(row: Row, key: string, table: string): Date | null {
  const v = row[key];
  if (v === null || v === undefined) return null;
  return date(row, key, table);
}
function rows(data: Row, key: string): Row[] {
  const v = data[key];
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > MAX_ROWS_PER_TABLE || v.some(r => typeof r !== 'object' || r === null || Array.isArray(r))) {
    throw new BackupError('This file isn’t an Iron Workout backup.');
  }
  return v as Row[];
}
function assertUniqueIds(list: { id: string }[], table: string) {
  const seen = new Set<string>();
  for (const r of list) {
    if (seen.has(r.id)) throw new BackupError(`The backup lists the same ${table} twice.`);
    seen.add(r.id);
  }
}

export interface ParsedBackup {
  exportedAt: Date | null;
  splits: (typeof workoutSplits.$inferInsert)[];
  templates: (typeof workoutTemplates.$inferInsert)[];
  templateExercises: (typeof templateExercises.$inferInsert)[];
  customExercises: (typeof exercises.$inferInsert)[];
  sessions: (typeof workoutSessions.$inferInsert)[];
  setLogs: (typeof setLogs.$inferInsert)[];
  mealTargets: (typeof mealTargets.$inferInsert)[];
  meals: (typeof mealLogs.$inferInsert)[];
  settings: { personalisation?: string; weightUnit: 'kg' | 'lbs'; defaultRestSeconds: number; theme: 'light' | 'dark' | 'system' } | null;
  /** Remembered rest/unit per exercise (absent from backups made before 1.8.2). */
  exercisePreferences: (typeof exercisePreferences.$inferInsert)[];
  /** Entries left out: unknown exercises, unfinished sessions, ids clashing with built-in exercises. */
  skipped: number;
}

/**
 * Validate and normalise an export produced by utils/exportData.ts.
 * Pure: no database access, so it can be unit-tested.
 * @param knownExerciseIds every exercise id in this app (built-in and custom)
 * @param builtInExerciseIds ids of the app's own exercises, which a backup may never overwrite
 */
export function parseBackup(json: string, knownExerciseIds: Set<string>, builtInExerciseIds: Set<string> = new Set()): ParsedBackup {
  let payload: unknown;
  try {
    payload = JSON.parse(json);
  } catch {
    throw new BackupError('This file isn’t an Iron Workout backup.');
  }
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) throw new BackupError('This file isn’t an Iron Workout backup.');
  const p = payload as Row;
  if (p.exportVersion !== SUPPORTED_VERSION || typeof p.data !== 'object' || p.data === null) {
    throw new BackupError(
      typeof p.exportVersion === 'number' && p.exportVersion > SUPPORTED_VERSION
        ? 'This backup was made by a newer version of the app.'
        : 'This file isn’t an Iron Workout backup.'
    );
  }
  const data = p.data as Row;
  let skipped = 0;
  const keep = (ok: boolean) => (ok ? true : (skipped++, false));

  const customExercises = rows(data, 'customExercises')
    .map(r => ({
      id: str(r, 'id', 'exercise'),
      name: str(r, 'name', 'exercise', 200),
      primaryMuscle: str(r, 'primaryMuscle', 'exercise', 50),
      secondaryMuscles: optStr(r, 'secondaryMuscles', 'exercise'),
      equipment: str(r, 'equipment', 'exercise', 50),
      isCustom: true,
    }))
    .filter(e => keep(!builtInExerciseIds.has(e.id)));
  assertUniqueIds(customExercises, 'exercise');
  const exerciseIds = new Set([...knownExerciseIds, ...customExercises.map(e => e.id)]);

  const splits = rows(data, 'workoutSplits').map(r => ({
    id: str(r, 'id', 'split'),
    name: str(r, 'name', 'split', 200),
    description: optStr(r, 'description', 'split'),
    createdAt: date(r, 'createdAt', 'split'),
  }));
  assertUniqueIds(splits, 'split');

  const TEMPLATE_TYPES = new Set(['upper', 'lower', 'custom']);
  const templates = rows(data, 'workoutTemplates').map(r => {
    const type = str(r, 'type', 'workout', 50);
    return {
      id: str(r, 'id', 'workout'),
      splitId: optStr(r, 'splitId', 'workout', 500),
      name: str(r, 'name', 'workout', 200),
      type: TEMPLATE_TYPES.has(type) ? type : 'custom',
      orderIndex: int(r, 'orderIndex', 'workout', 0, 10_000),
      dayOfWeek: optInt(r, 'dayOfWeek', 'workout', 0, 6),
      createdAt: date(r, 'createdAt', 'workout'),
    };
  });
  assertUniqueIds(templates, 'workout');

  const templateExerciseRows = rows(data, 'templateExercises')
    .map(r => ({
      id: str(r, 'id', 'workout exercise'),
      templateId: str(r, 'templateId', 'workout exercise'),
      exerciseId: str(r, 'exerciseId', 'workout exercise'),
      orderIndex: int(r, 'orderIndex', 'workout exercise', 0, 10_000),
      targetRepMin: optInt(r, 'targetRepMin', 'workout exercise', 0, 999),
      restSeconds: (REST_OPTIONS as readonly unknown[]).includes(r.restSeconds) ? r.restSeconds as number : null,
      targetRepMax: optInt(r, 'targetRepMax', 'workout exercise', 0, 999),
      targetSets: optInt(r, 'targetSets', 'workout exercise', 0, 100),
    }))
    .filter(r => keep(exerciseIds.has(r.exerciseId)));
  assertUniqueIds(templateExerciseRows, 'workout exercise');

  // Only finished sessions: an unfinished one would come back as a stray in-progress workout
  const allSessions = rows(data, 'workoutSessions').map(r => ({
    id: str(r, 'id', 'session'),
    templateId: optStr(r, 'templateId', 'session', 500),
    templateName: str(r, 'templateName', 'session', 200),
    startedAt: date(r, 'startedAt', 'session'),
    completedAt: optDate(r, 'completedAt', 'session'),
    durationSeconds: optInt(r, 'durationSeconds', 'session', 0, 7 * 24 * 3600),
  }));
  assertUniqueIds(allSessions, 'session');
  const sessions = allSessions.filter(s => keep(s.completedAt !== null));
  const sessionIds = new Set(sessions.map(s => s.id));

  const setLogRows = rows(data, 'setLogs')
    .map(r => ({
      id: str(r, 'id', 'set'),
      sessionId: str(r, 'sessionId', 'set'),
      exerciseId: str(r, 'exerciseId', 'set'),
      setNumber: int(r, 'setNumber', 'set', 1, 100),
      reps: int(r, 'reps', 'set', 0, 999),
      weight: num(r, 'weight', 'set', 0, 1000),
      restSeconds: optInt(r, 'restSeconds', 'set', 0, 3600),
      // Effort (reps in reserve, 0-3) and warm-up flag, added in 1.23; older backups have neither
      rir: optInt(r, 'rir', 'set', 0, 3),
      isWarmup: optBool(r, 'isWarmup', 'set'),
    }))
    .filter(r => keep(exerciseIds.has(r.exerciseId) && sessionIds.has(r.sessionId)));
  assertUniqueIds(setLogRows, 'set');

  const mealTargetRows = rows(data, 'mealTargets').map(r => ({
    id: str(r, 'id', 'meal target'),
    calories: int(r, 'calories', 'meal target', 0, 20_000),
    protein: int(r, 'protein', 'meal target', 0, 2_000),
    carbs: int(r, 'carbs', 'meal target', 0, 2_000),
    fat: int(r, 'fat', 'meal target', 0, 2_000),
    updatedAt: date(r, 'updatedAt', 'meal target'),
  }));
  assertUniqueIds(mealTargetRows, 'meal target');

  const meals = rows(data, 'mealLogs').map(r => {
    const d = str(r, 'date', 'meal', 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw invalid('meal');
    return {
      id: str(r, 'id', 'meal'),
      date: d,
      name: str(r, 'name', 'meal', 200),
      calories: int(r, 'calories', 'meal', 0, 20_000),
      protein: num(r, 'protein', 'meal', 0, 2_000),
      carbs: num(r, 'carbs', 'meal', 0, 2_000),
      fat: num(r, 'fat', 'meal', 0, 2_000),
      // Photos live outside the database and are not part of the backup
      photoFilename: null,
      createdAt: date(r, 'createdAt', 'meal'),
    };
  });
  assertUniqueIds(meals, 'meal');

  // Optional: older backups don't have it. Unknown values are dropped, not fatal.
  const seenPrefs = new Set<string>();
  const exercisePreferenceRows = rows(data, 'exercisePreferences')
    .map(r => {
      const rest = r.restSeconds;
      const unit = r.weightUnit;
      return {
        exerciseId: str(r, 'exerciseId', 'exercise preference'),
        ...(r.favourite === true ? { favourite: true } : {}),
        restSeconds: (REST_OPTIONS as readonly unknown[]).includes(rest) ? (rest as number) : null,
        weightUnit: unit === 'kg' || unit === 'lbs' ? unit : null,
      };
    })
    .filter(p => {
      if (seenPrefs.has(p.exerciseId)) throw new BackupError('The backup lists the same exercise preference twice.');
      seenPrefs.add(p.exerciseId);
      return keep(exerciseIds.has(p.exerciseId) && (p.favourite || p.restSeconds !== null || p.weightUnit !== null));
    });

  const settingsRow = rows(data, 'userSettings')[0];
  let settings: ParsedBackup['settings'] = null;
  if (settingsRow) {
    const rest = settingsRow.defaultRestSeconds;
    settings = {
      ...(typeof settingsRow.personalisation === 'string'
        ? { personalisation: JSON.stringify(decodePreferences(settingsRow.personalisation)) } : {}),
      weightUnit: settingsRow.weightUnit === 'lbs' ? 'lbs' : 'kg',
      theme: settingsRow.theme === 'light' || settingsRow.theme === 'dark' ? settingsRow.theme : 'system',
      defaultRestSeconds: typeof rest === 'number' && Number.isInteger(rest) && rest > 0 && rest <= 600 ? rest : 90,
    };
  }

  const exportedAt = typeof p.exportedAt === 'string' && !isNaN(new Date(p.exportedAt).getTime()) ? new Date(p.exportedAt) : null;

  return {
    exportedAt,
    splits,
    templates,
    templateExercises: templateExerciseRows,
    customExercises,
    sessions,
    setLogs: setLogRows,
    mealTargets: mealTargetRows,
    meals,
    settings,
    exercisePreferences: exercisePreferenceRows,
    skipped,
  };
}

/** Let the user pick a backup file and validate it. Returns null if they cancel. */
export async function pickBackup(): Promise<ParsedBackup | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'public.json', 'text/plain'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const file = new File(result.assets[0].uri);
  // asset.size can be missing; the file itself always knows its size
  const size = result.assets[0].size ?? file.size;
  if (!size || size > MAX_BACKUP_BYTES) {
    throw new BackupError('That file is too large to be an Iron Workout backup.');
  }
  const text = await file.text();
  const all = db.select({ id: exercises.id, isCustom: exercises.isCustom }).from(exercises).all();
  return parseBackup(
    text,
    new Set(all.map(e => e.id)),
    new Set(all.filter(e => !e.isCustom).map(e => e.id))
  );
}

type Transactor = Pick<typeof db, 'transaction'>;

/**
 * Replace all workout, meal and settings data with the backup.
 *
 * Drizzle's expo-sqlite transactions are synchronous: the callback must not be async,
 * or the transaction commits at the first await and a later failure can't roll back.
 * Every statement here is a synchronous `.run()`, so any error rolls back everything.
 */
export function restoreBackup(backup: ParsedBackup, database: Transactor = db): void {
  // Remember old meal photos so they can be removed once the restore has committed
  const oldPhotos = database === db
    ? db.select({ photo: mealLogs.photoFilename }).from(mealLogs).where(isNotNull(mealLogs.photoFilename)).all()
        .map(r => r.photo)
        .filter((f): f is string => typeof f === 'string')
    : [];

  database.transaction(tx => {
    tx.delete(setLogs).run();
    tx.delete(workoutSessions).run();
    tx.delete(templateExercises).run();
    tx.delete(workoutTemplates).run();
    tx.delete(workoutSplits).run();
    tx.delete(mealLogs).run();
    tx.delete(mealTargets).run();
    tx.delete(exercisePreferences).run();

    for (const e of backup.customExercises) {
      tx.insert(exercises)
        .values(e)
        .onConflictDoUpdate({
          target: exercises.id,
          set: { name: e.name, primaryMuscle: e.primaryMuscle, secondaryMuscles: e.secondaryMuscles, equipment: e.equipment },
          // Never touch the app's own exercises
          setWhere: eq(exercises.isCustom, true),
        })
        .run();
    }

    const insertAll = <T extends object>(table: Parameters<typeof tx.insert>[0], values: T[]) => {
      for (let i = 0; i < values.length; i += INSERT_CHUNK) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        tx.insert(table).values(values.slice(i, i + INSERT_CHUNK) as any).run();
      }
    };
    insertAll(workoutSplits, backup.splits);
    insertAll(workoutTemplates, backup.templates);
    insertAll(templateExercises, backup.templateExercises);
    insertAll(workoutSessions, backup.sessions);
    insertAll(setLogs, backup.setLogs);
    insertAll(mealTargets, backup.mealTargets);
    insertAll(mealLogs, backup.meals);
    insertAll(exercisePreferences, backup.exercisePreferences);

    if (backup.settings) {
      tx.insert(userSettings)
        .values({ id: 'default', ...backup.settings })
        .onConflictDoUpdate({ target: userSettings.id, set: backup.settings })
        .run();
    }
  });

  for (const photo of oldPhotos) {
    void deleteMealPhoto(photo).catch(e => {
      logError('remove-old-photo', e);
    });
  }
}
