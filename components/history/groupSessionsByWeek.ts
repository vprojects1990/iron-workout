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

/** Flatten sessions (newest first) into Mon–Sun week sections with a header row each. */
export function groupSessionsByWeek(sessions: WorkoutHistoryItem[], now: Date): HistoryRow[] {
  const rows: HistoryRow[] = [];
  let currentKey: string | null = null;
  let header: Extract<HistoryRow, { type: 'header' }> | null = null;
  for (const item of sessions) {
    const weekStart = getStartOfWeek(item.completedAt);
    const key = weekStart.toISOString();
    if (key !== currentKey) {
      currentKey = key;
      header = { type: 'header', key, title: weekTitle(weekStart, now), count: 0 };
      rows.push(header);
    }
    if (header) header.count += 1;
    rows.push({ type: 'session', item });
  }
  return rows;
}
