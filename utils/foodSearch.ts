import { db } from '@/db';
import { foodCache, foodSearchCache } from '@/db/schema';
import { desc, eq, inArray, sql } from 'drizzle-orm';
import Constants from 'expo-constants';
import { logError } from '@/utils/errorLog';

const USDA_BASE_URL = 'https://api.nal.usda.gov/fdc/v1/foods/search';
const CACHE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const NUTRIENT_IDS = { calories: 1008, protein: 1003, carbs: 1005, fat: 1004 } as const;

/** Thrown when the request fails (no connection) and nothing is cached for the search. */
export const OFFLINE_NO_CACHE = 'No internet connection and no cached results';

/** The request to USDA couldn't be made at all. */
class OfflineError extends Error {}

export type FoodItem = {
  fdcId: number;
  description: string;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
};

export type EstimatedMacros = {
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export function estimateMacros(food: FoodItem, weightGrams: number): EstimatedMacros {
  const factor = weightGrams / 100;
  return {
    name: food.description,
    calories: Math.round(food.caloriesPer100g * factor),
    protein: Math.round(food.proteinPer100g * factor * 10) / 10,
    carbs: Math.round(food.carbsPer100g * factor * 10) / 10,
    fat: Math.round(food.fatPer100g * factor * 10) / 10,
  };
}

// USDA FoodData Central API key is free (no cost, 1000 req/hr).
// It ships in the client bundle — acceptable risk for a free government API.
function getApiKey(): string {
  return Constants.expoConfig?.extra?.usdaApiKey ?? '';
}

function isCacheStale(cachedAt: number): boolean {
  return Date.now() - cachedAt > CACHE_MAX_AGE_MS;
}

type USDAFoodNutrient = { nutrientId: number; value: number };
type USDASearchFood = { fdcId: number; description: string; foodNutrients: USDAFoodNutrient[] };
type USDASearchResponse = { foods: USDASearchFood[] };

function parseUSDAFood(food: USDASearchFood): FoodItem {
  const getNutrient = (id: number) =>
    food.foodNutrients.find((n) => n.nutrientId === id)?.value ?? 0;
  return {
    fdcId: food.fdcId,
    description: food.description,
    caloriesPer100g: getNutrient(NUTRIENT_IDS.calories),
    proteinPer100g: getNutrient(NUTRIENT_IDS.protein),
    carbsPer100g: getNutrient(NUTRIENT_IDS.carbs),
    fatPer100g: getNutrient(NUTRIENT_IDS.fat),
  };
}

async function fetchFromUSDA(query: string, signal?: AbortSignal): Promise<FoodItem[]> {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('USDA API key not configured');

  const url = `${USDA_BASE_URL}?query=${encodeURIComponent(query)}&pageSize=10&dataType=Foundation,SR%20Legacy`;
  for (let attempt = 0; ; attempt++) {
    if (signal?.aborted) throw new Error('Search cancelled');
    const controller = new AbortController();
    const cancel = () => controller.abort();
    signal?.addEventListener('abort', cancel);
    const timeout = setTimeout(cancel, 6000);
    try {
      const response = await fetch(url, { headers: { 'X-Api-Key': apiKey }, signal: controller.signal })
        .catch(() => { throw new OfflineError(); });
      if (response.ok) {
        const data: USDASearchResponse = await response.json();
        if (!Array.isArray(data?.foods)) throw new Error('Invalid USDA response');
        return data.foods.map(parseUSDAFood);
      }
      if (attempt || ![408, 500, 502, 503, 504].includes(response.status) || response.headers?.get('Retry-After')) {
        throw new Error(`USDA API error: ${response.status}`);
      }
    } catch (error) {
      if (signal?.aborted || attempt || !(error instanceof OfflineError || controller.signal.aborted)) throw error;
    } finally {
      clearTimeout(timeout);
      signal?.removeEventListener('abort', cancel);
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}

type CacheResult = { items: FoodItem[]; stale: boolean };

async function getCachedResultsInternal(query: string): Promise<CacheResult | null> {
  const normalizedQuery = query.toLowerCase().trim();
  const cached = await db.select().from(foodSearchCache).where(eq(foodSearchCache.query, normalizedQuery));
  if (cached.length === 0) return null;

  const entry = cached[0];
  let fdcIds: number[];
  try {
    fdcIds = JSON.parse(entry.fdcIds);
    if (!Array.isArray(fdcIds)) return null;
  } catch {
    return null;
  }
  if (fdcIds.length === 0) return { items: [], stale: isCacheStale(entry.cachedAt) };

  const foods = await db.select().from(foodCache).where(inArray(foodCache.fdcId, fdcIds));
  // Preserve order from fdcIds
  const foodMap = new Map(foods.map((f) => [f.fdcId, f]));
  const results: FoodItem[] = [];
  for (const id of fdcIds) {
    const f = foodMap.get(id);
    if (f) results.push(f);
  }

  return { items: results, stale: isCacheStale(entry.cachedAt) };
}

async function cacheResults(query: string, foods: FoodItem[]): Promise<void> {
  const normalizedQuery = query.toLowerCase().trim();
  const now = Date.now();

  // Upsert food items
  for (const food of foods) {
    await db
      .insert(foodCache)
      .values({
        fdcId: food.fdcId,
        description: food.description,
        caloriesPer100g: food.caloriesPer100g,
        proteinPer100g: food.proteinPer100g,
        carbsPer100g: food.carbsPer100g,
        fatPer100g: food.fatPer100g,
        cachedAt: now,
      })
      .onConflictDoUpdate({
        target: foodCache.fdcId,
        set: {
          description: food.description,
          caloriesPer100g: food.caloriesPer100g,
          proteinPer100g: food.proteinPer100g,
          carbsPer100g: food.carbsPer100g,
          fatPer100g: food.fatPer100g,
          cachedAt: now,
        },
      });
  }

  // Upsert search query mapping
  const fdcIds = JSON.stringify(foods.map((f) => f.fdcId));
  await db
    .insert(foodSearchCache)
    .values({ query: normalizedQuery, fdcIds, cachedAt: now })
    .onConflictDoUpdate({
      target: foodSearchCache.query,
      set: { fdcIds, cachedAt: now },
    });
}

type SearchResult = { items: FoodItem[]; fallback: boolean };

export async function searchFoods(query: string, signal?: AbortSignal): Promise<SearchResult> {
  const term = query.trim();
  if (term.length < 2) return { items: [], fallback: false };

  const cached = await getCachedResultsInternal(term).catch(() => null);
  if (cached && !cached.stale && cached.items.length) return { items: cached.items, fallback: false };

  let fresh: FoodItem[];
  try {
    fresh = await fetchFromUSDA(term, signal);
  } catch (e) {
    if (signal?.aborted) throw e;
    if (cached?.items.length) return { items: cached.items, fallback: true };
    // Match literal text, including % and _, across foods saved by other queries.
    const matches = await db.select().from(foodCache)
      .where(sql`instr(lower(${foodCache.description}), ${term.toLowerCase()}) > 0`)
      .orderBy(desc(foodCache.cachedAt)).limit(10).catch(() => []);
    if (matches.length) return { items: matches, fallback: true };
    if (e instanceof OfflineError) throw new Error(OFFLINE_NO_CACHE);
    throw e;
  }
  await cacheResults(term, fresh).catch(e => logError('food-cache', e));
  return { items: fresh, fallback: false };
}
