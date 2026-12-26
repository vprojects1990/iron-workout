import { useState, useEffect, useCallback, useMemo } from 'react';
import { db } from '@/db';
import { mealTargets, mealLogs } from '@/db/schema';
import type { MealTarget, MealLog } from '@/db/schema';
import { desc, eq, and, gte, lte, sql } from 'drizzle-orm';
import { formatDateKey, getDaysOfWeek, isFutureDate } from '@/utils/mealDates';
import { copyMealPhoto, deleteMealPhoto } from '@/utils/mealImage';
import * as Crypto from 'expo-crypto';
import { logError } from '@/utils/errorLog';

// ── Types ──────────────────────────────────────────────────────────

export type MacroTotals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type MealInput = {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  photoFilename?: string | null;
};

export type AdherenceStatus = 'on-target' | 'close' | 'off-target' | 'over' | 'no-data';

export type WeekDaySummary = {
  date: string;
  dayOfWeek: number;
  totalCalories: number;
  totalProtein: number;
  mealCount: number;
  status: AdherenceStatus;
};

// ── Pure functions (exported for testing) ──────────────────────────

export function computeMacroTotals(
  meals: Pick<MealLog, 'calories' | 'protein' | 'carbs' | 'fat'>[]
): MacroTotals {
  return meals.reduce(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      protein: acc.protein + m.protein,
      carbs: acc.carbs + m.carbs,
      fat: acc.fat + m.fat,
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

export function getAdherenceStatus(
  totalCalories: number,
  mealCount: number,
  targetCalories: number
): AdherenceStatus {
  if (mealCount === 0 || targetCalories === 0) return 'no-data';
  const ratio = totalCalories / targetCalories;
  if (ratio > 1.1) return 'over';
  if (ratio >= 0.9) return 'on-target';
  if (ratio >= 0.75) return 'close';
  return 'off-target';
}

// ── Hook ───────────────────────────────────────────────────────────

// Keep different portions of the same food, but collapse repeat entries.
export function recentMealsFrom(rows: MealLog[]): MealLog[] {
  const seen = new Set<string>();
  const result: MealLog[] = [];
  for (const row of rows) {
    const key = JSON.stringify([row.name.trim().toLowerCase(), row.calories, row.protein, row.carbs, row.fat]);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(row);
    if (result.length === 8) break;
  }
  return result;
}

export function useMealTracking(selectedDate: string, weekOffset: number = 0) {
  const [recentMeals, setRecentMeals] = useState<MealLog[]>([]);
  const [meals, setMeals] = useState<MealLog[]>([]);
  const { targets, fetchTargets, updateTargets, error: targetError } = useMacroTargets();
  const [weekSummary, setWeekSummary] = useState<WeekDaySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  // ── Fetch meals for selected date ──

  const fetchMeals = useCallback(async () => {
    try {
      setLoading(true);
      const result = await db
        .select()
        .from(mealLogs)
        .where(eq(mealLogs.date, selectedDate))
        .orderBy(mealLogs.createdAt);
      setMeals(result);
      setError(null);
      try {
        const recent = await db.select().from(mealLogs)
          .orderBy(desc(mealLogs.createdAt), sql`rowid DESC`).limit(80);
        setRecentMeals(recentMealsFrom(recent));
      } catch (e) {
        setRecentMeals([]);
        logError('recent-meals', e);
      }
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch meals'));
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  // ── Fetch weekly summary ──

  const fetchWeekSummary = useCallback(async () => {
    try {
      const weekDays = getDaysOfWeek(weekOffset);
      const mondayKey = formatDateKey(weekDays[0]);
      const sundayKey = formatDateKey(weekDays[6]);

      const result = await db
        .select({
          date: mealLogs.date,
          totalCalories: sql<number>`SUM(${mealLogs.calories})`,
          totalProtein: sql<number>`SUM(${mealLogs.protein})`,
          mealCount: sql<number>`COUNT(*)`,
        })
        .from(mealLogs)
        .where(and(gte(mealLogs.date, mondayKey), lte(mealLogs.date, sundayKey)))
        .groupBy(mealLogs.date);

      const resultMap = new Map(result.map(r => [r.date, r]));
      const targetCals = targets?.calories ?? 2000;

      const summary: WeekDaySummary[] = weekDays.map(day => {
        const dateKey = formatDateKey(day);
        const data = resultMap.get(dateKey);
        const totalCalories = data?.totalCalories ?? 0;
        const mealCount = data?.mealCount ?? 0;

        let status: AdherenceStatus;
        if (isFutureDate(day)) {
          status = 'no-data';
        } else {
          status = getAdherenceStatus(totalCalories, mealCount, targetCals);
        }

        return {
          date: dateKey,
          dayOfWeek: day.getDay(),
          totalCalories,
          totalProtein: data?.totalProtein ?? 0,
          mealCount,
          status,
        };
      });

      setWeekSummary(summary);
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch week summary'));
    }
  }, [weekOffset, targets?.calories]);

  // ── Effects ──

  const refetch = useCallback(async () => {
    await Promise.all([fetchTargets(), fetchMeals()]);
  }, [fetchTargets, fetchMeals]);

  useEffect(() => {
    fetchMeals();
  }, [fetchMeals]);

  useEffect(() => {
    fetchWeekSummary();
  }, [fetchWeekSummary]);

  // ── Mutations ──
  // Each returns whether it was saved, so the screen can keep its sheet open and say so when it
  // wasn't. A failed write is logged, not turned into the screen's load error.

  const addMeal = useCallback(async (input: MealInput, copyPhoto = false): Promise<boolean> => {
    let copied: string | null = null;
    try {
      if (copyPhoto && input.photoFilename) copied = copyMealPhoto(input.photoFilename);
      const id = `meal-${Crypto.randomUUID()}`;
      await db.insert(mealLogs).values({
        id,
        date: selectedDate,
        name: input.name,
        calories: input.calories,
        protein: input.protein,
        carbs: input.carbs,
        fat: input.fat,
        photoFilename: copyPhoto ? copied : input.photoFilename ?? null,
        createdAt: new Date(),
      });
      await fetchMeals();
      await fetchWeekSummary();
      return true;
    } catch (e) {
      if (copied) await deleteMealPhoto(copied).catch(err => logError('copy-meal-photo', err));
      logError('add-meal', e);
      return false;
    }
  }, [selectedDate, fetchMeals, fetchWeekSummary]);

  const updateMeal = useCallback(async (id: string, input: Partial<MealInput>): Promise<boolean> => {
    try {
      // The old photo is removed only after the row no longer points to it, so a failed update
      // leaves the meal exactly as it was
      let oldPhoto: string | null = null;
      if ('photoFilename' in input) {
        const [existing] = await db
          .select({ photoFilename: mealLogs.photoFilename })
          .from(mealLogs)
          .where(eq(mealLogs.id, id));
        if (existing?.photoFilename && existing.photoFilename !== input.photoFilename) oldPhoto = existing.photoFilename;
      }
      await db.update(mealLogs).set(input).where(eq(mealLogs.id, id));
      if (oldPhoto) await deleteMealPhoto(oldPhoto).catch(e => logError('update-meal-photo', e));
      await fetchMeals();
      await fetchWeekSummary();
      return true;
    } catch (e) {
      logError('update-meal', e);
      return false;
    }
  }, [fetchMeals, fetchWeekSummary]);

  const deleteMeal = useCallback(async (id: string): Promise<boolean> => {
    try {
      // Query DB directly to avoid stale closure over meals state
      const [meal] = await db
        .select({ photoFilename: mealLogs.photoFilename })
        .from(mealLogs)
        .where(eq(mealLogs.id, id));
      // Row first, then its photo (best effort): a failed delete keeps the meal and its photo
      await db.delete(mealLogs).where(eq(mealLogs.id, id));
      if (meal?.photoFilename) await deleteMealPhoto(meal.photoFilename).catch(e => logError('delete-meal-photo', e));
      await fetchMeals();
      await fetchWeekSummary();
      return true;
    } catch (e) {
      logError('delete-meal', e);
      return false;
    }
  }, [fetchMeals, fetchWeekSummary]);

  // ── Computed ──

  const totals = useMemo(() => computeMacroTotals(meals), [meals]);

  return {
    meals,
    recentMeals,
    targets,
    totals,
    weekSummary,
    loading,
    error: error ?? targetError,
    addMeal,
    updateMeal,
    deleteMeal,
    updateTargets,
    refetch,
  };
}

export function useMacroTargets() {
  const [targets, setTargets] = useState<MealTarget | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  // ── Fetch targets ──

  const fetchTargets = useCallback(async () => {
    try {
      const result = await db
        .select()
        .from(mealTargets)
        .where(eq(mealTargets.id, 'default'));
      setError(null);
      setTargets(result[0] ?? null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch targets'));
    } finally {
      setLoading(false);
    }
  }, []);

  const updateTargets = useCallback(async (
    newTargets: { calories: number; protein: number; carbs: number; fat: number }
  ): Promise<boolean> => {
    try {
      await db.insert(mealTargets).values({
        id: 'default',
        ...newTargets,
        updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: mealTargets.id,
        set: { ...newTargets, updatedAt: new Date() },
      });
      await fetchTargets();
      return true;
    } catch (e) {
      logError('update-targets', e);
      return false;
    }
  }, [fetchTargets]);

  useEffect(() => { void fetchTargets(); }, [fetchTargets]);
  return { targets, loading, error, fetchTargets, updateTargets };
}
