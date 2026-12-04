/**
 * Date ranges for filtering History. Local calendar days: `from` is the start of its day and `to`
 * the end of its day, both inclusive.
 */
export type RangePreset = 'all' | '4w' | '3m' | 'thisYear' | 'lastYear';

export type DateRange =
  | { kind: 'preset'; preset: Exclude<RangePreset, 'all'> }
  | { kind: 'custom'; from: Date; to: Date };

export const RANGE_PRESETS: { preset: RangePreset; label: string }[] = [
  { preset: 'all', label: 'All time' },
  { preset: '4w', label: 'Last 4 weeks' },
  { preset: '3m', label: 'Last 3 months' },
  { preset: 'thisYear', label: 'This year' },
  { preset: 'lastYear', label: 'Last year' },
];

export const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

/** The concrete bounds of a range on `now`'s calendar. */
export function rangeBounds(range: DateRange, now: Date): { from: Date; to: Date } {
  if (range.kind === 'custom') {
    const [a, b] = range.from <= range.to ? [range.from, range.to] : [range.to, range.from];
    return { from: startOfDay(a), to: endOfDay(b) };
  }
  const y = now.getFullYear();
  switch (range.preset) {
    case '4w':
      return { from: startOfDay(new Date(y, now.getMonth(), now.getDate() - 27)), to: endOfDay(now) };
    case '3m': {
      // The day after the same date three months back, capped at that month's length
      // (31 May → 1 Mar, 31 Dec → 1 Oct), so the start never jumps when a month is short
      const m = now.getMonth() - 3;
      const lastDay = new Date(y, m + 1, 0).getDate();
      return { from: new Date(y, m, Math.min(now.getDate(), lastDay) + 1), to: endOfDay(now) };
    }
    case 'thisYear':
      return { from: new Date(y, 0, 1), to: endOfDay(now) };
    case 'lastYear':
      return { from: new Date(y - 1, 0, 1), to: endOfDay(new Date(y - 1, 11, 31)) };
  }
}

export function inRange(date: Date, bounds: { from: Date; to: Date }): boolean {
  const t = date.getTime();
  return t >= bounds.from.getTime() && t <= bounds.to.getTime();
}

const dayMonth = (d: Date, withYear: boolean) =>
  d.toLocaleDateString(undefined, withYear ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });

/** For a sentence: "the last 4 weeks", "2025", "3 Mar – 18 Apr 2025". */
export function rangePhrase(range: DateRange, now: Date): string {
  if (range.kind === 'preset' && (range.preset === '4w' || range.preset === '3m')) {
    return `the ${rangeLabel(range, now).toLowerCase()}`;
  }
  return rangeLabel(range, now);
}

/** The chip text: the preset's name, or "3 Mar – 18 Apr 2025" for a custom range. */
export function rangeLabel(range: DateRange, now: Date): string {
  if (range.kind === 'preset') {
    if (range.preset === 'lastYear') return String(now.getFullYear() - 1);
    if (range.preset === 'thisYear') return String(now.getFullYear());
    return RANGE_PRESETS.find(p => p.preset === range.preset)?.label ?? '';
  }
  const { from, to } = rangeBounds(range, now);
  const sameDay = startOfDay(from).getTime() === startOfDay(to).getTime();
  if (sameDay) return dayMonth(from, true);
  const sameYear = from.getFullYear() === to.getFullYear();
  return `${dayMonth(from, !sameYear)} – ${dayMonth(to, true)}`;
}
