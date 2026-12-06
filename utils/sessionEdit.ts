/**
 * Fixing a finished workout's sets: parsing what was typed, and working out the smallest set of
 * database changes. Pure, no database. Weights are stored in kg.
 */

export const MAX_WEIGHT_KG = 1000;
export const MAX_REPS = 999;

/** A logged set as stored. */
export type StoredSet = { id: string; exerciseId: string; setNumber: number; weight: number; reps: number };

/** A row on the edit screen, in display order. `id` is null for a set added while editing. */
export type EditRow = {
  key: string;
  id: string | null;
  exerciseId: string;
  weightText: string;
  repsText: string;
  /** What the row showed when the screen opened, so an untouched weight keeps its exact kg value. */
  initialWeightText: string;
  originalWeightKg: number | null;
  /** Shown as "W"; kept as it is when saving (edits change weight, reps and order only). */
  isWarmup?: boolean;
};

export type ParsedRow = { id: string | null; exerciseId: string; weight: number; reps: number };

export type SessionDiff = {
  updates: { id: string; setNumber: number; weight: number; reps: number }[];
  deletes: string[];
  inserts: { exerciseId: string; setNumber: number; weight: number; reps: number }[];
};

/** Display text for a stored weight. */
export function weightText(kg: number, toDisplay: (kg: number) => number): string {
  const w = toDisplay(kg);
  return Number.isInteger(w) ? `${w}` : `${Math.round(w * 100) / 100}`;
}

/**
 * Parse one row. Returns the set in kg, or an error message for that row.
 * An untouched weight keeps its stored kg value, so a set shown in lbs isn't rewritten by rounding.
 */
export function parseRow(row: EditRow, toKg: (display: number) => number): ParsedRow | { error: string } {
  const repsRaw = row.repsText.trim();
  if (!/^\d+$/.test(repsRaw)) return { error: 'Reps must be a whole number' };
  const reps = Number(repsRaw);
  if (reps < 1 || reps > MAX_REPS) return { error: `Reps must be 1–${MAX_REPS}` };

  let weight: number;
  if (row.originalWeightKg !== null && row.weightText.trim() === row.initialWeightText.trim()) {
    weight = row.originalWeightKg;
  } else {
    const raw = row.weightText.trim().replace(',', '.');
    if (raw === '') weight = 0;
    // "80", "82.5", "8." and ".5" are fine; one decimal separator only
    else if (!/^(\d+\.?\d*|\.\d+)$/.test(raw)) return { error: 'Weight must be a number' };
    else weight = toKg(Number(raw));
  }
  if (!(weight >= 0) || weight > MAX_WEIGHT_KG) return { error: 'Weight is out of range' };
  return { id: row.id, exerciseId: row.exerciseId, weight, reps };
}

/**
 * Changes that turn `original` into `edited`. Set numbers are renumbered 1..n per exercise in
 * the edited order; unchanged rows produce no update.
 */
export function diffSessionSets(original: readonly StoredSet[], edited: readonly ParsedRow[]): SessionDiff {
  const byId = new Map(original.map(s => [s.id, s]));
  const kept = new Set<string>();
  const counters = new Map<string, number>();
  const diff: SessionDiff = { updates: [], deletes: [], inserts: [] };

  for (const row of edited) {
    const setNumber = (counters.get(row.exerciseId) ?? 0) + 1;
    counters.set(row.exerciseId, setNumber);
    const before = row.id ? byId.get(row.id) : undefined;
    if (before) {
      kept.add(before.id);
      if (before.setNumber !== setNumber || before.weight !== row.weight || before.reps !== row.reps) {
        diff.updates.push({ id: before.id, setNumber, weight: row.weight, reps: row.reps });
      }
    } else {
      diff.inserts.push({ exerciseId: row.exerciseId, setNumber, weight: row.weight, reps: row.reps });
    }
  }
  for (const s of original) if (!kept.has(s.id)) diff.deletes.push(s.id);
  return diff;
}

export const isEmptyDiff = (d: SessionDiff) => d.updates.length + d.deletes.length + d.inserts.length === 0;
