/**
 * Format a date relative to now: "Today", "Yesterday", "Monday", "Jan 15"
 */
export function formatRelativeDate(date: Date): string {
  const diffDays = calendarDaysBetween(date, new Date());

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return date.toLocaleDateString('en-US', { weekday: 'long' });
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

/**
 * Format how long ago a date was: "Today", "Yesterday", "3 days ago", "2 weeks ago"
 */
export function formatLastPerformed(date: Date | null): string {
  if (!date) return 'Never';

  const diffDays = calendarDaysBetween(date, new Date());

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
  return `${Math.floor(diffDays / 30)} months ago`;
}

/**
 * Format a duration in seconds: "45m", "1h 30m"
 */
export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return mins + 'm';
  const hours = Math.floor(mins / 60);
  const remainingMins = mins % 60;
  return hours + 'h ' + remainingMins + 'm';
}

/**
 * Get the start of the week (Monday) for a given date
 */
export function getStartOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? 6 : day - 1;
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Get midnight of a given date
 */
export function getStartOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Get the number of calendar days between a date and now
 */
export function getDaysSinceDate(date: Date | null): number {
  if (!date) return Infinity;
  return calendarDaysBetween(date, new Date());
}

/** Whole calendar days from `from` to `to` (yesterday 23:00 → today 01:00 is 1). */
export function calendarDaysBetween(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  return Math.round((b.getTime() - a.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * The Workout tab's greeting for the phone's local time: morning from 5:00, afternoon from
 * 12:00, evening from 17:00 until 4:59 (a late-night session is still "evening").
 */
export function getGreeting(date: Date): 'Good morning' | 'Good afternoon' | 'Good evening' {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** The same moment `months` calendar months earlier (31 Mar less 1 month → 3 Mar, as Date does). */
export function monthsBefore(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() - months);
  return d;
}
