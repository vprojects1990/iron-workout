import { workoutTrends, macroEnergy, weeklyCounts } from '../metricCharts';
import { priorSession } from '../historyTools';

test('each volume graph uses only matching past workouts, with the same baseline as Compare', () => {
  const history = ['a', 'b', null, 'a', 'a', 'a', 'a', 'a', 'a'].map((templateId, i) => ({
    templateId,
    templateName: 'Upper',
    completedAt: new Date(2026, 10, 22 - i),
    id: String(i),
    totalSets: 1,
    totalVolume: 80,
    exerciseCount: 1,
    prCount: 0,
    durationSeconds: 600,
  }));
  const trends = workoutTrends(history);
  expect(trends.get('0')?.map((r) => r.id)).toEqual(['5', '4', '3', '2', '0']);
  for (const row of history) {
    const points = trends.get(row.id)!;
    expect(points[points.length - 2]).toEqual(priorSession(history, row));
    expect(points[points.length - 1]).toEqual(row);
  }
});

test('uses calories for the macro split and ignores invalid values', () => {
  expect(macroEnergy(10, 20, 10)).toEqual([40, 80, 90]);
  expect(macroEnergy(0, -5, NaN)).toEqual([0, 0, 0]);
});

test('frequency includes empty weeks and resets on Monday', () => {
  const rows = [1, 15, 16, 21, 23].map((day) => ({ completedAt: new Date(2026, 5, day) }));
  expect(weeklyCounts(rows, new Date(2026, 5, 22))).toEqual([0, 0, 0, 0, 1, 0, 3, 0]);
});
