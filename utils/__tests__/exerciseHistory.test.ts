import { sessionVolume } from '../exerciseHistory';
import { buildExerciseHistory, formatSets, type HistoryRow, chartWindow } from '../exerciseHistory';

const day = (d: number) => new Date(Date.UTC(2026, 10, d, 18));
const row = (sessionId: string, d: number, setNumber: number, weight: number, reps: number): HistoryRow => ({
  sessionId,
  completedAt: day(d),
  templateName: 'Upper A',
  setNumber,
  weight,
  reps,
});

describe('buildExerciseHistory', () => {
  it('groups sets by session, oldest first, sets in order', () => {
    const sessions = buildExerciseHistory([
      row('s2', 10, 2, 82.5, 6),
      row('s1', 3, 1, 80, 8),
      row('s2', 10, 1, 82.5, 8),
      row('s1', 3, 2, 80, 7),
    ]);
    expect(sessions.map(s => s.sessionId)).toEqual(['s1', 's2']);
    expect(sessions[1].sets).toEqual([{ weight: 82.5, reps: 8 }, { weight: 82.5, reps: 6 }]);
    expect(sessions[1].heaviest).toBe(82.5);
    expect(sessions[0].bestE1rm).toBeCloseTo(80 * (1 + 8 / 30), 5);
  });

  it('flags PR sessions against every earlier session, never the first', () => {
    const sessions = buildExerciseHistory([
      row('s1', 1, 1, 80, 8),
      row('s2', 2, 1, 80, 8), // same: no PR
      row('s3', 3, 1, 80, 10), // more reps: e1RM PR
      row('s4', 4, 1, 75, 8), // weaker: no PR
      row('s5', 5, 1, 85, 3), // heavier: weight PR
    ]);
    expect(sessions.map(s => s.isPR)).toEqual([false, false, true, false, true]);
  });

  it('copes with bodyweight and high-rep sets', () => {
    const [s] = buildExerciseHistory([row('s1', 1, 1, 0, 15)]);
    expect(s.heaviest).toBe(0);
    expect(s.bestE1rm).toBeNull();
    expect(s.isPR).toBe(false);
  });
});

describe('formatSets', () => {
  it('lists sets in the display unit', () => {
    expect(formatSets([{ weight: 80, reps: 8 }, { weight: 77.5, reps: 10 }], kg => kg)).toBe('80 × 8, 77.5 × 10');
    expect(formatSets([{ weight: 0, reps: 12 }], kg => kg)).toBe('12 reps');
  });
});

describe('chartWindow', () => {
  const now = new Date(2026, 11, 6, 12, 0);
  const item = (y: number, mo: number, d: number, isPR = false) => ({ s: { completedAt: new Date(y, mo, d, 12, 0), isPR } });

  it('keeps the past 12 months, including a session exactly at the cutoff', () => {
    const items = [item(2025, 5, 1), item(2025, 11, 6), item(2026, 6, 1)];
    const { inWindow, hasOlder } = chartWindow(items, now, 12);
    expect(inWindow.map(i => i.s.completedAt.getFullYear())).toEqual([2025, 2026]);
    expect(hasOlder).toBe(true);
  });

  it('says when everything is older, and keeps all-time PR flags on what it keeps', () => {
    expect(chartWindow([item(2024, 0, 1)], now, 12)).toEqual({ inWindow: [], hasOlder: true });
    const recentPR = item(2026, 10, 1, true);
    expect(chartWindow([item(2023, 0, 1), recentPR], now, 12).inWindow[0]?.s.isPR).toBe(true);
    expect(chartWindow([recentPR], now, 12).hasOlder).toBe(false);
  });
});

it('sums each working weight times reps before rounding', () => {
  expect(sessionVolume({ sets: [{ weight: 12.5, reps: 7 }, { weight: 15, reps: 5 }] })).toBe(162.5);
  expect(sessionVolume({ sets: [] })).toBe(0);
});
