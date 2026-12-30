import * as Crypto from 'expo-crypto';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { isNotNull } from 'drizzle-orm';
import { db } from '@/db';
import { exercises, setLogs, workoutSessions } from '@/db/schema';
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/constants/Labels';
import { STRONG_EXERCISE_MAP, type StrongCustomSpec } from '@/constants/strongExerciseMap';
import { MAX_EXERCISE_NAME, cleanName, nameKey } from '@/utils/customExercise';
import { MAX_WORKOUT_SECONDS } from '@/utils/insights';

const DAY_ROLLOVER_HOUR = 4;

/**
 * Import workout history from a Strong CSV export ("Export Data" in Strong's settings).
 *
 * Parsing and planning are pure, so they can be tested without a database. The import only adds
 * rows: existing workouts, sets and exercises are never changed.
 */

/** Thrown with a message that is safe to show the user as-is. */
export class StrongImportError extends Error {}

export const MAX_STRONG_BYTES = 10 * 1024 * 1024;
const MAX_ROWS = 100_000;
const MAX_NAME = 200;
/** A set with more reps than this is a typo (88 for 8) and is skipped. */
export const MAX_REPS = 50;
const MAX_WEIGHT_KG = 1000;
const MAX_REST_SECONDS = 3600;
const MAX_FIELDS = 64;
const MAX_FIELD_CHARS = 1000;
/** Same limits as a backup restore (utils/importData.ts), so imported data can always be restored. */
const MAX_SET_NUMBER = 100;
export const MAX_IMPORT_SETS = 50_000;
export const MAX_NEW_EXERCISES = 500;
const EARLIEST = new Date(2000, 0, 1).getTime();
const DAY_MS = 24 * 60 * 60 * 1000;
const INSERT_CHUNK = 100;
// Control, zero-width and bidi-override characters never belong in a name
const INVISIBLE = /[\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;

const REQUIRED_COLUMNS = ['Date', 'Workout Name', 'Duration', 'Exercise Name', 'Set Order', 'Weight', 'Reps', 'Seconds'] as const;

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** RFC 4180: quoted fields, "" inside quotes, CRLF or LF line ends, optional BOM. */
export function parseCsv(text: string, maxRows = MAX_ROWS): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const pushRow = () => {
    row.push(field);
    field = '';
    // Skip blank lines
    if (!(row.length === 1 && row[0] === '')) {
      rows.push(row);
      if (rows.length > maxRows) throw new StrongImportError('That file has too many rows to be a Strong export.');
    }
    row = [];
  };
  for (; i < text.length; i++) {
    const ch = text[i];
    if (field.length > MAX_FIELD_CHARS) throw new StrongImportError('That file isn’t a Strong export.');
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
      if (row.length > MAX_FIELDS) throw new StrongImportError('That file isn’t a Strong export.');
    } else if (ch === '\n') {
      pushRow();
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) pushRow();
  return rows;
}

// ---------------------------------------------------------------------------
// Strong rows
// ---------------------------------------------------------------------------

export type StrongSet = { exerciseName: string; weight: number; reps: number; restSeconds: number | null; isWarmup?: true };

export type StrongWorkout = {
  name: string;
  startedAt: Date;
  durationSeconds: number | null;
  /** Sets in the order they were logged. */
  sets: StrongSet[];
};

export type StrongSkipped = { typoReps: number; badRows: number };

/** `warmups`: Strong's W sets, imported as warm-up sets. */
export type StrongExport = { workouts: StrongWorkout[]; skipped: StrongSkipped; warmups: number };

/** "53m", "1h", "1h 10m", "122h 6m" -> seconds. Null when it can't be read. */
export function parseDuration(raw: string): number | null {
  const s = raw.trim();
  const m = /^(?:(\d{1,5})h)?\s*(?:(\d{1,4})m)?\s*(?:(\d{1,4})s)?$/.exec(s);
  if (!s || !m || (!m[1] && !m[2] && !m[3])) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0);
}

/** "2024-07-16 09:46:01" in the phone's local time. Null when invalid. */
export function parseStrongDate(raw: string, now: Date = new Date()): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(raw.trim());
  if (!m) return null;
  const [y, mo, d, h, mi, se] = [m[1], m[2], m[3], m[4], m[5], m[6] ?? '0'].map(Number) as [number, number, number, number, number, number];
  const date = new Date(y, mo - 1, d, h, mi, se);
  // Reject roll-overs such as 2024-02-31
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  // Nothing before 2000 or in the future
  if (date.getTime() < EARLIEST || date.getTime() > now.getTime() + DAY_MS) return null;
  return date;
}

/** Strip invisible characters, collapse spaces, and cut to a length without splitting a character. */
export function safeName(raw: string, max: number): string {
  return Array.from(cleanName(raw.replace(INVISIBLE, ''))).slice(0, max).join('').trim();
}

const KG_PER_LB = 0.45359237;

/**
 * Strong stores a pound entry as kg rounded to 2 decimals (140 lb -> 63.5). Iron Workout stores it as
 * 140 / 2.20462 to 3 decimals (63.503). Land pound entries on Iron Workout's value so the same plate
 * load compares equal across the switch-over. Plain kg entries (60, 62.5) are left alone.
 */
export function normaliseWeight(kg: number): number {
  const rounded = Math.round(kg * 100) / 100;
  if (Math.round(rounded * 2) === rounded * 2) return rounded;
  const lbs = Math.round((rounded / KG_PER_LB) * 4) / 4;
  if (Math.abs(Math.round(lbs * KG_PER_LB * 100) / 100 - rounded) > 0.005) return rounded;
  return Math.round((lbs / 2.20462) * 1000) / 1000;
}

function finite(raw: string): number | null {
  if (raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function parseStrongCsv(text: string): StrongExport {
  const rows = parseCsv(text);
  const header = rows[0]?.map(h => h.trim());
  if (!header || REQUIRED_COLUMNS.some(c => !header.includes(c))) {
    throw new StrongImportError('That file isn’t a Strong export. In Strong, use Settings > Export Data and choose the CSV.');
  }
  const col = Object.fromEntries(REQUIRED_COLUMNS.map(c => [c, header.indexOf(c)])) as Record<(typeof REQUIRED_COLUMNS)[number], number>;

  const byKey = new Map<string, StrongWorkout>();
  // The latest set of each exercise in each workout, for Rest Timer rows
  const lastSet = new Map<string, StrongSet>();
  const skipped: StrongSkipped = { typoReps: 0, badRows: 0 };
  let warmups = 0;

  for (const r of rows.slice(1)) {
    const get = (c: (typeof REQUIRED_COLUMNS)[number]) => r[col[c]] ?? '';
    const dateRaw = get('Date');
    const startedAt = parseStrongDate(dateRaw);
    const name = safeName(get('Workout Name'), 100);
    const exerciseName = safeName(get('Exercise Name'), MAX_NAME);
    if (!startedAt || !name || name.length > MAX_NAME || !exerciseName || exerciseName.length > MAX_NAME) {
      skipped.badRows++;
      continue;
    }

    const key = `${dateRaw.trim()}|${name}`;
    let workout = byKey.get(key);
    if (!workout) {
      const d = parseDuration(get('Duration'));
      workout = {
        name,
        startedAt,
        // A timer left running for hours isn't a real duration
        durationSeconds: d !== null && d > 0 && d <= MAX_WORKOUT_SECONDS ? d : null,
        sets: [],
      };
      byKey.set(key, workout);
    }

    const order = get('Set Order').trim();
    if (order === 'Rest Timer') {
      const seconds = finite(get('Seconds'));
      // The rest belongs to the set before it, of the same exercise
      const last = lastSet.get(`${key}|${exerciseName}`);
      if (last && seconds !== null && seconds > 0 && seconds <= MAX_REST_SECONDS && last.restSeconds === null) {
        last.restSeconds = Math.round(seconds);
      }
      continue;
    }
    // Warm-up sets (W) come across as warm-ups: shown, but left out of PRs and progression
    const isWarmup = order.toUpperCase() === 'W';
    if (!isWarmup && !/^\d+$/.test(order)) {
      // Drop sets (D) and failure sets (F) are still real sets; anything else is unknown
      if (order !== 'D' && order !== 'F') {
        skipped.badRows++;
        continue;
      }
    }

    const weight = finite(get('Weight'));
    const reps = finite(get('Reps'));
    if (weight === null || reps === null || weight < 0 || weight > MAX_WEIGHT_KG || reps < 0 || !Number.isInteger(reps)) {
      skipped.badRows++;
      continue;
    }
    if (reps > MAX_REPS) {
      skipped.typoReps++;
      continue;
    }
    if (reps === 0) {
      // Strong exports unfinished sets with 0 reps
      skipped.badRows++;
      continue;
    }
    const set: StrongSet = { exerciseName, weight: normaliseWeight(weight), reps, restSeconds: null };
    if (isWarmup) {
      set.isWarmup = true;
      warmups++;
    }
    workout.sets.push(set);
    lastSet.set(`${key}|${exerciseName}`, set);
  }

  const workouts = [...byKey.values()]
    .filter(w => w.sets.length > 0)
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  return { workouts, skipped, warmups };
}

// ---------------------------------------------------------------------------
// Exercises
// ---------------------------------------------------------------------------

export type LibraryExercise = { id: string; name: string; primaryMuscle: string; equipment: string; isCustom: boolean };

export type ResolvedExercise = { id: string } | { create: StrongCustomSpec };

const EQUIPMENT_WORDS: [RegExp, string][] = [
  [/plate[- ]?loaded/, 'plateLoaded'],
  [/smith|machine|plate|assisted|lever/, 'machine'],
  [/barbell|ez bar/, 'barbell'],
  [/dumbbell|kettlebell/, 'dumbbell'],
  [/cable|band|rope/, 'cable'],
  [/bodyweight|weighted/, 'bodyweight'],
];

const MUSCLE_WORDS: [RegExp, string][] = [
  [/calf|calves/, 'calves'],
  [/crunch|plank|\babs?\b|sit.?up|oblique|core|twist/, 'core'],
  [/wrist|forearm/, 'forearms'],
  [/tricep|skull|pushdown|dip/, 'triceps'],
  [/curl/, 'biceps'],
  [/leg curl|hamstring|deadlift|good morning/, 'hamstrings'],
  [/glute|hip thrust|kickback|abduct|bridge/, 'glutes'],
  [/squat|leg press|leg extension|lunge|step.?up|adduct/, 'quads'],
  [/bench|chest|fly|pec|push.?up/, 'chest'],
  [/shoulder|overhead|lateral|delt|raise|face pull|upright/, 'shoulders'],
  [/row|pulldown|pull.?up|chin|lat\b|shrug|trap|back/, 'back'],
];

function lookup(words: [RegExp, string][], text: string, fallback: string): string {
  return words.find(([re]) => re.test(text))?.[1] ?? fallback;
}

/** "Lateral Raise (Machine)" -> a custom spec with name "Machine Lateral Raise". */
export function inferCustom(strongName: string): StrongCustomSpec {
  const clean = cleanName(strongName);
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(clean);
  const base = cleanName(m ? m[1]! : clean) || clean;
  const qualifier = m ? cleanName(m[2]!) : '';
  const lower = `${base} ${qualifier}`.toLowerCase();
  // "leg curl" must win over the generic "curl"
  const muscle = /leg curl/.test(lower) ? 'hamstrings' : lookup(MUSCLE_WORDS, lower, 'core');
  const equipment = lookup(EQUIPMENT_WORDS, qualifier.toLowerCase(), lookup(EQUIPMENT_WORDS, lower, 'machine'));
  const name = (qualifier ? `${base} ${qualifier}` : base).replace(/(^|\s)(\S)/g, (_m, sp: string, ch: string) => sp + ch.toUpperCase());
  return { name: safeName(name, MAX_EXERCISE_NAME), primaryMuscle: muscle, equipment };
}

/**
 * Which Iron Workout exercise a Strong name becomes:
 * 1. the explicit map; 2. an existing exercise with the same name; 3. a new custom exercise.
 * A custom spec is reused when an exercise with its name already exists (so imports don't duplicate).
 */
export type ExerciseIndex = { ids: Set<string>; byName: Map<string, string> };

/** Built once per import, so matching stays linear however many names the file has. */
export function indexLibrary(library: readonly LibraryExercise[]): ExerciseIndex {
  const byName = new Map<string, string>();
  // First match wins, as Array.find would
  for (const e of library) if (!byName.has(nameKey(e.name))) byName.set(nameKey(e.name), e.id);
  return { ids: new Set(library.map(e => e.id)), byName };
}

export function resolveExercise(strongName: string, library: readonly LibraryExercise[] | ExerciseIndex): ResolvedExercise {
  const index = Array.isArray(library) ? indexLibrary(library) : (library as ExerciseIndex);
  const key = nameKey(strongName);

  // Own keys only: a file can name an exercise "constructor" or "__proto__"
  const mapped = Object.prototype.hasOwnProperty.call(STRONG_EXERCISE_MAP, key) ? STRONG_EXERCISE_MAP[key] : undefined;
  if (typeof mapped === 'string' && index.ids.has(mapped)) return { id: mapped };

  const same = index.byName.get(key);
  if (same) return { id: same };

  const spec = mapped && typeof mapped !== 'string' ? mapped : inferCustom(strongName);
  const existing = index.byName.get(nameKey(spec.name));
  if (existing) return { id: existing };
  // "Romanian Deadlift (Dumbbell)" is the built-in "Dumbbell Romanian Deadlift"
  const m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(cleanName(strongName));
  if (m) {
    const flipped = index.byName.get(nameKey(`${m[2]} ${m[1]}`));
    if (flipped) return { id: flipped };
  }
  return {
    create: {
      name: spec.name,
      primaryMuscle: Object.prototype.hasOwnProperty.call(MUSCLE_LABELS, spec.primaryMuscle) ? spec.primaryMuscle : 'core',
      equipment: Object.prototype.hasOwnProperty.call(EQUIPMENT_LABELS, spec.equipment) ? spec.equipment : 'machine',
    },
  };
}

// ---------------------------------------------------------------------------
// Plan + apply
// ---------------------------------------------------------------------------

type NewExerciseRow = typeof exercises.$inferInsert;
type NewSessionRow = typeof workoutSessions.$inferInsert;
type NewSetRow = typeof setLogs.$inferInsert;

export type StrongImportPlan = {
  exercises: NewExerciseRow[];
  sessions: NewSessionRow[];
  sets: NewSetRow[];
  summary: {
    workouts: number;
    sets: number;
    firstDate: Date | null;
    lastDate: Date | null;
    newExercises: string[];
    alreadyInApp: number;
    skipped: StrongSkipped;
    /** Sets imported as warm-ups. */
    warmups: number;
  };
};

/** Calendar day with the app's 4am rollover: a 00:30 finish belongs to the evening before. */
function dayKey(d: Date): string {
  const t = new Date(d.getTime() - DAY_ROLLOVER_HOUR * 60 * 60 * 1000);
  return `${t.getFullYear()}-${t.getMonth()}-${t.getDate()}`;
}

export function planStrongImport(
  data: StrongExport,
  existingStarts: readonly Date[],
  library: readonly LibraryExercise[],
  newId: () => string = () => Crypto.randomUUID()
): StrongImportPlan {
  // A day already logged in Iron Workout keeps its own session
  const takenDays = new Set(existingStarts.map(dayKey));

  const index = indexLibrary(library);
  const resolved = new Map<string, string>();
  const newExercises: NewExerciseRow[] = [];
  const exerciseFor = (strongName: string): string => {
    const key = nameKey(strongName);
    const hit = resolved.get(key);
    if (hit) return hit;
    const r = resolveExercise(strongName, index);
    let id: string;
    if ('id' in r) {
      id = r.id;
    } else {
      if (newExercises.length >= MAX_NEW_EXERCISES) {
        throw new StrongImportError('That file has too many different exercises to import.');
      }
      id = `custom-${newId()}`;
      newExercises.push({ id, ...r.create, secondaryMuscles: null, isCustom: true });
      index.ids.add(id);
      index.byName.set(nameKey(r.create.name), id);
    }
    resolved.set(key, id);
    return id;
  };

  const sessions: NewSessionRow[] = [];
  const sets: NewSetRow[] = [];
  let alreadyInApp = 0;

  for (const w of data.workouts) {
    const t = w.startedAt.getTime();
    if (takenDays.has(dayKey(w.startedAt))) {
      alreadyInApp++;
      continue;
    }
    // Two Strong workouts on one day are both kept; only Iron Workout's days block an import
    const sessionId = `strong-${newId()}`;
    sessions.push({
      id: sessionId,
      templateId: null,
      templateName: w.name.slice(0, 100),
      startedAt: w.startedAt,
      completedAt: new Date(t + (w.durationSeconds ?? 0) * 1000),
      durationSeconds: w.durationSeconds,
    });
    const counters = new Map<string, number>();
    for (const s of w.sets) {
      const exerciseId = exerciseFor(s.exerciseName);
      const n = (counters.get(exerciseId) ?? 0) + 1;
      counters.set(exerciseId, n);
      if (n > MAX_SET_NUMBER) continue;
      if (sets.length >= MAX_IMPORT_SETS) {
        throw new StrongImportError('That file has too many sets to import in one go.');
      }
      sets.push({
        id: `strong-${newId()}`,
        sessionId,
        exerciseId,
        setNumber: n,
        reps: s.reps,
        weight: s.weight,
        restSeconds: s.restSeconds,
        isWarmup: s.isWarmup === true,
      });
    }
  }

  return {
    exercises: newExercises,
    sessions,
    sets,
    summary: {
      workouts: sessions.length,
      sets: sets.length,
      firstDate: sessions[0]?.startedAt ?? null,
      lastDate: sessions[sessions.length - 1]?.startedAt ?? null,
      newExercises: newExercises.map(e => e.name),
      alreadyInApp,
      skipped: data.skipped,
      warmups: sets.filter(s => s.isWarmup).length,
    },
  };
}

type Transactor = Pick<typeof db, 'transaction'>;

/**
 * Insert everything in one transaction. Drizzle's expo-sqlite transaction is synchronous:
 * every statement is a `.run()`, so any failure rolls the whole import back.
 */
export function applyStrongImport(plan: StrongImportPlan, database: Transactor = db): void {
  database.transaction(tx => {
    const insertAll = <T>(table: Parameters<typeof tx.insert>[0], values: T[]) => {
      for (let i = 0; i < values.length; i += INSERT_CHUNK) {
        tx.insert(table).values(values.slice(i, i + INSERT_CHUNK) as any).run();
      }
    };
    insertAll(exercises, plan.exercises);
    insertAll(workoutSessions, plan.sessions);
    insertAll(setLogs, plan.sets);
  });
}

/** Let the user pick a Strong CSV and plan the import against this phone's data. Null if cancelled. */
export async function pickStrongImport(): Promise<StrongImportPlan | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['text/csv', 'text/comma-separated-values', 'public.comma-separated-values-text', 'text/plain'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || result.assets.length === 0) return null;
  const file = new File(result.assets[0].uri);
  const size = result.assets[0].size ?? file.size;
  if (!size) throw new StrongImportError('That file is empty.');
  if (size > MAX_STRONG_BYTES) throw new StrongImportError('That file is too large to be a Strong export.');
  const data = parseStrongCsv(await file.text());
  if (data.workouts.length === 0) {
    throw new StrongImportError('No finished workouts were found in that file.');
  }
  const library = db
    .select({ id: exercises.id, name: exercises.name, primaryMuscle: exercises.primaryMuscle, equipment: exercises.equipment, isCustom: exercises.isCustom })
    .from(exercises)
    .all();
  // Only finished workouts block a day; an unfinished leftover shouldn't hide Strong history
  const starts = db
    .select({ startedAt: workoutSessions.startedAt })
    .from(workoutSessions)
    .where(isNotNull(workoutSessions.completedAt))
    .all()
    .map(s => s.startedAt);
  return planStrongImport(data, starts, library);
}
