import { matchesHistory, monthStats, percent, priorSession, topSet } from '../historyTools';
import type { WorkoutHistoryItem } from '@/types';

const session: WorkoutHistoryItem = {
  id: 'last', templateId: 'a', templateName: 'Monday - Upper', completedAt: new Date(2026, 1, 2),
  totalSets: 5, totalVolume: 500, durationSeconds: 1800, exerciseCount: 1,
  exerciseNames: ['Incline Bench Press'], prCount: 1,
};

it('combines search, PR and non-overlapping duration boundaries', () => {
  expect(matchesHistory(session, ' BENCH ', true, '30–59m')).toBe(true);
  expect(matchesHistory(session, 'squat', true, '30–59m')).toBe(false);
  expect(matchesHistory(session, '', false, 'Under 30m')).toBe(false);
  expect(matchesHistory({ ...session, durationSeconds: 3600 }, '', true, '60m+')).toBe(true);
  expect(matchesHistory({ ...session, prCount: 0 }, '', true, 'Any')).toBe(false);
  expect(matchesHistory({ ...session, durationSeconds: 0 }, '', false, 'Under 30m')).toBe(false);
});

it('matches the last template even after renaming, ignoring another with the same title', () => {
  const earlier = { ...session, id: 'old', completedAt: new Date(2026, 0, 30) };
  expect(priorSession([session, { ...earlier, templateId: 'b' }, { ...earlier, templateName: 'Push' }], session)?.id).toBe('old');
  expect(priorSession([session], session)).toBeUndefined();
});

it('counts unique local training days, all sessions and only the selected month', () => {
  const rows = [session, { ...session, id: 'second' }, { ...session, completedAt: new Date(2025, 1, 2) }];
  expect(monthStats(rows, session.completedAt)).toEqual({ days: 1, sessions: 2, volume: 1000, records: new Set([2]) });
});

it('excludes warm-ups and breaks weight ties by reps', () => {
  const sets = [ { weight: 90, reps: 1, isWarmup: true }, { weight: 70, reps: 6 }, { weight: 70, reps: 8 } ];
  expect(topSet({ name: 'Press', exerciseId: 'p', equipment: 'barbell', maxWeight: 70, isPR: false,
    sets: sets.map(set => ({ ...set, isPR: false })) })?.reps).toBe(8);
});

it('displays signed changes without dividing by zero', () => {
  expect(percent(105, 100)).toBe('+5%');
  expect(percent(70, 80)).toBe('-12.5%');
  expect(percent(70, 0)).toBeNull();
});
