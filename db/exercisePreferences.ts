import { inArray } from 'drizzle-orm';
import { db } from '@/db';
import { exercisePreferences } from '@/db/schema';
import { REST_OPTIONS, WEIGHT_UNITS } from '@/constants/Training';
import type { ExerciseSettings } from '@/types';
import type { WeightUnit } from '@/hooks/useSettings';

export type ExercisePreferenceRow = { exerciseId: string; restSeconds: number | null; weightUnit: string | null };

const isRest = (v: unknown): v is number => (REST_OPTIONS as readonly number[]).includes(v as number);
const isUnit = (v: unknown): v is WeightUnit => (WEIGHT_UNITS as readonly string[]).includes(v as string);

/** A workout exercise's settings from its saved preference; anything unknown falls back to the defaults. */
export function toExerciseSettings(pref: ExercisePreferenceRow | undefined): ExerciseSettings {
  return {
    restSecondsOverride: isRest(pref?.restSeconds) ? pref!.restSeconds : null,
    weightUnitOverride: isUnit(pref?.weightUnit) ? pref!.weightUnit : null,
  };
}

/** Saved preferences for these exercises, keyed by exercise id (synchronous read). */
export function loadExercisePreferences(exerciseIds: readonly string[]): Map<string, ExercisePreferenceRow> {
  const ids = [...new Set(exerciseIds)];
  if (ids.length === 0) return new Map();
  const rows = db.select().from(exercisePreferences).where(inArray(exercisePreferences.exerciseId, ids)).all();
  return new Map(rows.map(r => [r.exerciseId, r]));
}

/** Like loadExercisePreferences, but a failed read means "no preferences" (they're optional). */
export function loadExercisePreferencesSafe(
  exerciseIds: readonly string[],
  onError: (e: unknown) => void
): Map<string, ExercisePreferenceRow> {
  try {
    return loadExercisePreferences(exerciseIds);
  } catch (e) {
    onError(e);
    return new Map();
  }
}

/** Remember an exercise's rest time and/or unit for future workouts (synchronous upsert). */
export function saveExercisePreference(
  exerciseId: string,
  patch: { restSeconds?: number | null; weightUnit?: WeightUnit | null }
): void {
  if (patch.restSeconds != null && !isRest(patch.restSeconds)) throw new Error('Invalid rest time');
  if (patch.weightUnit != null && !isUnit(patch.weightUnit)) throw new Error('Invalid weight unit');
  const set: Partial<ExercisePreferenceRow> = {};
  if (patch.restSeconds !== undefined) set.restSeconds = patch.restSeconds;
  if (patch.weightUnit !== undefined) set.weightUnit = patch.weightUnit;
  if (Object.keys(set).length === 0) return;
  db.insert(exercisePreferences)
    .values({ exerciseId, restSeconds: set.restSeconds ?? null, weightUnit: set.weightUnit ?? null })
    .onConflictDoUpdate({ target: exercisePreferences.exerciseId, set })
    .run();
}
