import {decodeEquipment,type Equipment} from './equipment';
export const defaultPreferences = {
  equipment: undefined as Equipment | undefined,
  showWarmups: true, rememberWarmups: false,
  autoRest: true, timerSound: true, timerVibration: true, haptics: true, completionSound: false,
  currentKg: null as number | null, goalKg: null as number | null, weeklyKg: null as number | null,
};
export type Preferences = typeof defaultPreferences;

export function decodePreferences(raw: unknown): Preferences {
  const result = { ...defaultPreferences };
  if (typeof raw !== 'string') return result;
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return result;
    if(data.equipment)result.equipment=decodeEquipment(data.equipment);
    for (const key of ['showWarmups', 'rememberWarmups', 'autoRest', 'timerSound', 'timerVibration', 'haptics', 'completionSound'] as const) {
      if (typeof data[key] === 'boolean') result[key] = data[key];
    }
    for (const key of ['currentKg', 'goalKg', 'weeklyKg'] as const) {
      const n = data[key];
      if (Number.isFinite(n) && (key === 'weeklyKg' || n > 0)) result[key] = n;
    }
  } catch {
    return result;
  }
  return result;
}

// Shared by the feedback handlers and UI, including controls mounted before Settings opened.
let current = defaultPreferences;
const listeners = new Set<() => void>();
export const getPreferences = () => current;
export function applyPreferences(next: Preferences) {
  current = next;
  listeners.forEach(fn => fn());
}
export function subscribePreferences(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

export function macroBalance(targets: { calories: number; protein: number; carbs: number; fat: number }) {
  const kcal = [targets.protein * 4, targets.carbs * 4, targets.fat * 9];
  const total = kcal.reduce((a, b) => a + b, 0);
  const shares = kcal.map(value => total ? value / total : 0);
  const rounded = shares.map(value => Math.floor(value * 100));
  if (total) {
    const order = [0, 1, 2].sort((a, b) => (shares[b] * 100 - rounded[b]) - (shares[a] * 100 - rounded[a]));
    for (const i of order.slice(0, 100 - rounded.reduce((a, b) => a + b, 0))) rounded[i]++;
  }
  return { total, remaining: targets.calories - total, shares, percentages: rounded };
}

export function restDuration(input: string) {
  return /^[0-9]{1,3}$/.test(input) && Number(input) > 0 && Number(input) <= 600 ? Number(input) : null;
}
