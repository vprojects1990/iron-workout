import { rangeBounds, inRange, rangeLabel, rangePhrase } from '../historyRange';

// Thu 4 Dec 2026, mid-afternoon, local time
const now = new Date(2026, 11, 4, 15, 30);
const day = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

describe('rangeBounds', () => {
  it('last 4 weeks is 28 days including today', () => {
    const b = rangeBounds({ kind: 'preset', preset: '4w' }, now);
    expect(b.from).toEqual(new Date(2026, 10, 7));
    expect(inRange(day(2026, 11, 7, 0), b)).toBe(true);
    expect(inRange(day(2026, 11, 6, 23), b)).toBe(false);
    expect(inRange(day(2026, 12, 4, 23), b)).toBe(true);
  });

  it('last 3 months starts the day after the same date three months ago', () => {
    const b = rangeBounds({ kind: 'preset', preset: '3m' }, now);
    expect(b.from).toEqual(new Date(2026, 8, 5));
  });

  it('last 3 months never jumps at month-end or the turn of the year', () => {
    const from = (y: number, m: number, d: number) => rangeBounds({ kind: 'preset', preset: '3m' }, day(y, m, d)).from;
    expect(from(2026, 5, 30)).toEqual(new Date(2026, 2, 1));
    expect(from(2026, 5, 31)).toEqual(new Date(2026, 2, 1));
    expect(from(2026, 6, 1)).toEqual(new Date(2026, 2, 2));
    expect(from(2026, 12, 31)).toEqual(new Date(2026, 9, 1));
    expect(from(2027, 1, 1)).toEqual(new Date(2026, 9, 2));
    // Leap year: 31 May 2028 looks back to February (29 days)
    expect(from(2028, 5, 31)).toEqual(new Date(2028, 2, 1));
    expect(from(2028, 5, 29)).toEqual(new Date(2028, 2, 1));
    // Never moves backwards from one day to the next
    let prev = 0;
    for (let d = new Date(2026, 0, 1); d.getFullYear() < 2029; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
      const t = rangeBounds({ kind: 'preset', preset: '3m' }, d).from.getTime();
      expect(t).toBeGreaterThanOrEqual(prev);
      prev = t;
    }
  });

  it('this year and last year are calendar years', () => {
    const thisYear = rangeBounds({ kind: 'preset', preset: 'thisYear' }, now);
    expect(inRange(day(2026, 1, 1, 0), thisYear)).toBe(true);
    expect(inRange(day(2025, 12, 31, 23), thisYear)).toBe(false);
    const lastYear = rangeBounds({ kind: 'preset', preset: 'lastYear' }, now);
    expect(inRange(day(2025, 1, 1, 0), lastYear)).toBe(true);
    expect(inRange(new Date(2025, 11, 31, 23, 59), lastYear)).toBe(true);
    expect(inRange(day(2026, 1, 1, 0), lastYear)).toBe(false);
  });

  it('a custom range covers whole days and accepts the dates either way round', () => {
    const b = rangeBounds({ kind: 'custom', from: day(2025, 4, 18), to: day(2025, 3, 3) }, now);
    expect(inRange(day(2025, 3, 3, 0), b)).toBe(true);
    expect(inRange(new Date(2025, 3, 18, 23, 59), b)).toBe(true);
    expect(inRange(day(2025, 4, 19, 0), b)).toBe(false);
  });
});

describe('rangeLabel', () => {
  it('names presets, using the year for calendar years', () => {
    expect(rangeLabel({ kind: 'preset', preset: '4w' }, now)).toBe('Last 4 weeks');
    expect(rangeLabel({ kind: 'preset', preset: 'thisYear' }, now)).toBe('2026');
    expect(rangeLabel({ kind: 'preset', preset: 'lastYear' }, now)).toBe('2025');
  });

  it('shows a custom range with the year once when both ends share it', () => {
    const label = rangeLabel({ kind: 'custom', from: day(2025, 3, 3), to: day(2025, 4, 18) }, now);
    expect(label).toContain('–');
    expect(label.match(/2025/g)).toHaveLength(1);
    const across = rangeLabel({ kind: 'custom', from: day(2024, 12, 20), to: day(2025, 1, 5) }, now);
    expect(across).toContain('2024');
    expect(across).toContain('2025');
  });

  it('reads naturally in a sentence', () => {
    expect(rangePhrase({ kind: 'preset', preset: '4w' }, now)).toBe('the last 4 weeks');
    expect(rangePhrase({ kind: 'preset', preset: 'lastYear' }, now)).toBe('2025');
  });

  it('shows a single day once', () => {
    expect(rangeLabel({ kind: 'custom', from: day(2025, 3, 3, 8), to: day(2025, 3, 3, 20) }, now)).not.toContain('–');
  });
});
