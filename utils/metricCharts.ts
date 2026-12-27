import type { WorkoutHistoryItem } from '@/types';
import { workoutKey } from './historyRecords';
import { getStartOfWeek } from './dates';

export function macroEnergy(protein: number, carbs: number, fat: number) {
  return [protein * 4, carbs * 4, fat * 9].map((n) => (Number.isFinite(n) ? Math.max(0, n) : 0));
}

// Same template first, falling back to workout name when either template is absent.
// Retain only the latest five per key, independent of History search and date filters.
export function workoutTrends(history: WorkoutHistoryItem[]) {
  const result = new Map<string, WorkoutHistoryItem[]>();
  const buckets = new Map<string, WorkoutHistoryItem[]>();
  for (const row of [...history].reverse()) {
    const name = workoutKey(row.templateName);
    const id = row.templateId;
    const keys = id ? ['id:' + id, 'free:' + name] : ['all:' + name];
    const prior = keys
      .flatMap((k) => buckets.get(k) ?? [])
      .filter((r) => r.completedAt < row.completedAt)
      .sort((a, b) => +a.completedAt - +b.completedAt)
      .slice(-4);
    result.set(row.id, [...prior, row]);
    for (const key of ['all:' + name, id ? 'id:' + id : 'free:' + name]) {
      buckets.set(key, [...(buckets.get(key) ?? []).slice(-4), row]);
    }
  }
  return result;
}

export function weeklyCounts(sessions: { completedAt: Date }[], now: Date) {
  const counts = new Map<number, number>();
  const start = getStartOfWeek(now);
  for (let i = 7; i >= 0; i--) {
    const week = new Date(start);
    week.setDate(week.getDate() - 7 * i);
    counts.set(+week, 0);
  }
  for (const s of sessions) {
    const key = +getStartOfWeek(s.completedAt);
    if (counts.has(key) && s.completedAt <= now) counts.set(key, counts.get(key)! + 1);
  }
  return [...counts.values()];
}
