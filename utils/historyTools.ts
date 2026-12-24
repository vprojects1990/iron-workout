import type { WorkoutHistoryItem, ExerciseDetail } from '@/types';
import { workoutKey } from './historyRecords';

export const durations = ['Any', 'Under 30m', '30–59m', '60m+'] as const;
export type Duration = typeof durations[number];

export function matchesHistory(h: WorkoutHistoryItem, query: string, records: boolean, duration: Duration) {
  const text = query.trim().toLowerCase();
  if (text && !h.exerciseNames?.some(name => name.toLowerCase().includes(text))) return false;
  if (records && !h.prCount) return false;
  const seconds = h.durationSeconds;
  if (duration === 'Any') return true;
  if (seconds <= 0) return false;
  return duration === 'Under 30m' ? seconds < 1800 : duration === '30–59m' ? seconds >= 1800 && seconds < 3600 : seconds >= 3600;
}

// History arrives newest first. Never let the visible filters change the baseline.
export function priorSession(items: WorkoutHistoryItem[], current: WorkoutHistoryItem) {
  return items.find(row => row.completedAt < current.completedAt &&
    (current.templateId && row.templateId ? current.templateId === row.templateId :
      workoutKey(current.templateName) === workoutKey(row.templateName)));
}

export function topSet(exercise?: ExerciseDetail) {
  return exercise?.sets.filter(set => !set.isWarmup)
    .sort((a, b) => b.weight - a.weight || b.reps - a.reps)[0];
}

export function percent(value: number, previous: number) {
  if (previous <= 0) return null;
  const change = Math.round((value - previous) * 1000 / previous) / 10;
  return (change > 0 ? '+' : '') + change + '%';
}

export function monthStats(rows: WorkoutHistoryItem[], first: Date) {
  const month = rows.filter(row => row.completedAt.getMonth() === first.getMonth() &&
    row.completedAt.getFullYear() === first.getFullYear());
  return {
    sessions: month.length,
    days: new Set(month.map(row => row.completedAt.getDate())).size,
    volume: month.reduce((total, row) => total + row.totalVolume, 0),
    records: new Set(month.filter(row => row.prCount > 0).map(row => row.completedAt.getDate())),
  };
}
