import type { WorkoutHistoryItem } from '@/types';
import { getStartOfWeek, calendarDaysBetween } from '@/utils/dates';

export type HistoryRow =
  | { type: 'header'; key: string; title: string; count: number }
  | { type: 'session'; item: WorkoutHistoryItem };

/** "Today", "Yesterday", weekday within the last 6 days, then "Fri, Nov 20". */
export function formatSessionDate(date: Date, now: Date = new Date()): string {
  const days = calendarDaysBetween(date, now);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return date.toLocaleDateString('en-US', { weekday: 'long' });
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function weekTitle(weekStart: Date, now: Date): string {
  const thisWeek = getStartOfWeek(now);
  const weeksAgo = Math.round(calendarDaysBetween(weekStart, thisWeek) / 7);
  if (weeksAgo === 0) return 'This Week';
  if (weeksAgo === 1) return 'Last Week';
  const sameYear = weekStart.getFullYear() === now.getFullYear();
  return `Week of ${weekStart.toLocaleDateString('en-US', sameYear ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

/**
 * Flatten sessions into Mon–Sun week sections with a header row each.
 * Expects sessions newest first (as useWorkoutHistory returns them): weeks stay in that order; inside a week sessions run Monday to Sunday, like a calendar.
 */
export function groupSessionsByWeek(sessions: WorkoutHistoryItem[], now: Date): HistoryRow[] {
  const weeks: Array<{ key: string; weekStart: Date; items: WorkoutHistoryItem[] }> = [];
  for (const item of sessions) {
    const weekStart = getStartOfWeek(item.completedAt);
    const key = weekStart.toISOString();
    const last = weeks[weeks.length - 1];
    if (last && last.key === key) last.items.push(item);
    else weeks.push({ key, weekStart, items: [item] });
  }

  const rows: HistoryRow[] = [];
  for (const week of weeks) {
    rows.push({ type: 'header', key: week.key, title: weekTitle(week.weekStart, now), count: week.items.length });
    const inDayOrder = [...week.items].sort((x, y) => x.completedAt.getTime() - y.completedAt.getTime());
    for (const item of inDayOrder) rows.push({ type: 'session', item });
  }
  return rows;
}
