import { historyProgress, progressChange } from '../historyProgress';

const session = (completedAt: Date) => ({ completedAt, totalSets: 3, totalVolume: 105.25 });

it('compares Monday through Wednesday with the same weekdays and excludes future days', () => {
  const rows = [4, 6, 7, 10, 11, 11, 13, 14].map(d => session(new Date(2026, 4, d, 23, 59)));
  const data = historyProgress(rows, new Date(2026, 4, 13), 'week', null);
  expect(data.span).toBe(7);
  expect(data.current.map(day => day.workouts)).toEqual([2, 2, 3]);
  expect(data.previous.map(day => day.sets)).toEqual([3, 3, 6]);
  expect(data.current[2].volume).toBe(315.75);
});

it('caps the previous month at its last day, including leap days', () => {
  const data = historyProgress([session(new Date(2024, 2, 1))], new Date(2024, 2, 31), 'month', null);
  expect(data.current).toHaveLength(31);
  expect(data.previous).toHaveLength(29);
  expect(data.previous[28].volume).toBe(0);
  expect(data.current[30].workouts).toBe(1);
});

it('compares January with December only through the same date', () => {
  const rows = [1, 2, 3].map(d => session(new Date(2025, 11, d)));
  const data = historyProgress(rows, new Date(2026, 0, 2), 'month', null);
  expect(data.previous.map(day => day.workouts)).toEqual([1, 2]);
  expect(data.current[1].volume).toBe(0);
});

it('uses yesterday for one selected day and the previous equal window for presets', () => {
  const today = new Date(2026, 11, 22);
  const rows = [session(today), session(new Date(2026, 11, 21))];
  const day = historyProgress(rows, today, 'month', { kind: 'custom', from: today, to: today });
  expect(day.span).toBe(1);
  expect(day.previous[0].workouts).toBe(1);
  const range = historyProgress(rows, today, 'week', { kind: 'preset', preset: '4w' });
  expect(range.span).toBe(28);
  expect(range.previous).toHaveLength(28);
  expect(range.current[27].sets).toBe(6);
});

it('compares like units without inventing percentages for a missing baseline', () => {
  expect(progressChange(3, 2, 'workouts')).toBe('1 more workout');
  expect(progressChange(21, 42, 'sets')).toBe('50% fewer sets');
  expect(progressChange(125, 100, 'volume')).toBe('25% more volume');
  expect(progressChange(1, 0, 'volume')).not.toContain('%');
  expect(progressChange(0, 0, 'sets')).toBe('No activity in either period');
});
