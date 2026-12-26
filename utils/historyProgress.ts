import type { WorkoutHistoryItem } from '@/types';
import { calendarDaysBetween, getStartOfWeek } from './dates';
import { rangeBounds, startOfDay, type DateRange } from './historyRange';

export type Period = 'week' | 'month';
export type Metric = 'workouts' | 'sets' | 'volume';
type Session = Pick<WorkoutHistoryItem, 'completedAt' | 'totalSets' | 'totalVolume'>;
const shift = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

function series(rows: readonly Session[], start: Date, length: number) {
  const days = Array.from({ length }, (_, i) => ({
    date: shift(start, i), workouts: 0, sets: 0, volume: 0,
  }));
  for (const row of rows) {
    const day = days[calendarDaysBetween(start, row.completedAt)];
    if (!day) continue;
    day.workouts++;
    day.sets += row.totalSets;
    day.volume += row.totalVolume;
  }
  for (let i = 1; i < days.length; i++) {
    days[i].workouts += days[i - 1].workouts;
    days[i].sets += days[i - 1].sets;
    days[i].volume += days[i - 1].volume;
  }
  return days;
}

export function historyProgress(rows: readonly Session[], now: Date, period: Period, range: DateRange | null) {
  const bounds = range && rangeBounds(range, now);
  const month = period === 'month' && !range;
  const start = bounds?.from ?? (month ? new Date(now.getFullYear(), now.getMonth(), 1) : getStartOfWeek(now));
  const length = calendarDaysBetween(start, bounds?.to ?? startOfDay(now)) + 1;
  const span = range ? length : month ? new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() : 7;
  const previousStart = month ? new Date(now.getFullYear(), now.getMonth() - 1, 1) : shift(start, range ? -length : -7);
  // February may end before the selected day in March. Never count March twice.
  const previousLength = Math.min(length, calendarDaysBetween(previousStart, start));
  return {
    span,
    current: series(rows, start, length),
    previous: series(rows, previousStart, previousLength),
  };
}

export function progressChange(value: number, previous: number, metric: Metric) {
  if (previous === 0) return value === 0 ? 'No activity in either period' : 'No previous ' + metric + ' to compare';
  if (value === previous) return 'Same ' + metric;
  const delta = Math.abs(value - previous);
  if (metric === 'workouts') return delta + (value > previous ? ' more' : ' fewer') + (delta === 1 ? ' workout' : ' workouts');
  const pct = Math.round(delta / previous * 1000) / 10;
  return (pct || '<0.1') + '% ' + (value > previous ? 'more ' : metric === 'sets' ? 'fewer ' : 'less ') + metric;
}
