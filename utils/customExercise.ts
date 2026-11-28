import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/constants/Labels';

/** Pure rules for creating your own exercise. No database access here, so it's easy to test. */

export const MAX_EXERCISE_NAME = 60;

export type ExerciseLike = { id: string; name: string; equipment: string; primaryMuscle: string };

export type CustomExerciseInput = { name: string; primaryMuscle: string | null; equipment: string | null };

export type ValidCustomExercise = { name: string; primaryMuscle: string; equipment: string };

export type ValidationResult =
  | { ok: true; value: ValidCustomExercise }
  | { ok: false; field: 'name' | 'primaryMuscle' | 'equipment'; reason: 'empty' | 'tooLong' | 'invalid' | 'duplicate'; message: string };

/** Trim and collapse runs of whitespace. */
export function cleanName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/** For the name carried over from the search: "landmine press" -> "Landmine Press". */
export function titleCase(raw: string): string {
  return cleanName(raw).replace(/(^|\s)(\S)/g, (_m, space: string, ch: string) => space + ch.toUpperCase());
}

/** Case-insensitive comparison key for names. */
export function nameKey(raw: string): string {
  return cleanName(raw).toLowerCase();
}

/** Every exercise whose name matches, built-in or custom. */
export function findNameMatches<T extends ExerciseLike>(name: string, existing: readonly T[]): T[] {
  const key = nameKey(name);
  if (!key) return [];
  return existing.filter(e => nameKey(e.name) === key);
}

/** Label for a key, reading only the table's own keys (a backup can hold any string). */
export function labelFor(labels: Record<string, string>, key: string): string {
  return Object.prototype.hasOwnProperty.call(labels, key) ? (labels[key] as string) : key;
}

export function equipmentLabel(key: string): string {
  return labelFor(EQUIPMENT_LABELS, key);
}

export function validateCustomExercise(input: CustomExerciseInput, existing: readonly ExerciseLike[]): ValidationResult {
  const name = cleanName(input.name);
  if (!name) return { ok: false, field: 'name', reason: 'empty', message: 'Give the exercise a name' };
  if (name.length > MAX_EXERCISE_NAME) {
    return { ok: false, field: 'name', reason: 'tooLong', message: `Keep it under ${MAX_EXERCISE_NAME} characters` };
  }
  if (!input.primaryMuscle || !Object.prototype.hasOwnProperty.call(MUSCLE_LABELS, input.primaryMuscle)) {
    return { ok: false, field: 'primaryMuscle', reason: 'invalid', message: 'Pick a muscle area' };
  }
  if (!input.equipment || !Object.prototype.hasOwnProperty.call(EQUIPMENT_LABELS, input.equipment)) {
    return { ok: false, field: 'equipment', reason: 'invalid', message: 'Pick the equipment' };
  }
  const duplicate = findNameMatches(name, existing).find(e => e.equipment === input.equipment);
  if (duplicate) {
    return {
      ok: false,
      field: 'name',
      reason: 'duplicate',
      message: `You already have ${duplicate.name} (${equipmentLabel(duplicate.equipment)})`,
    };
  }
  return { ok: true, value: { name, primaryMuscle: input.primaryMuscle, equipment: input.equipment } };
}
