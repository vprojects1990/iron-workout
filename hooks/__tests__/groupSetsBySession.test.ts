import { groupSetsBySessionNewestFirst } from '@/hooks/useProgressiveOverload';

jest.mock('@/db', () => ({ db: {} }));

const set = (sessionId: string, day: number, setNumber: number, weight: number, reps: number) => ({
  sessionId, setNumber, weight, reps, completedAt: new Date(2026, 10, day, 19), templateName: 'Upper A',
});

describe('groupSetsBySessionNewestFirst', () => {
  it('orders sessions newest first even when rows arrive oldest first', () => {
    const rows = [
      set('w1', 9, 1, 77.5, 8), set('w1', 9, 2, 77.5, 8),
      set('w2', 16, 1, 80, 8), set('w2', 16, 2, 80, 8),
      set('w3', 23, 1, 82.5, 7), set('w3', 23, 2, 82.5, 6),
    ];
    const groups = [...groupSetsBySessionNewestFirst(rows).values()];
    expect(groups.map(g => g.weight)).toEqual([82.5, 80, 77.5]);
    expect(groups[0].reps).toEqual([7, 6]);
  });

  it('orders sets within a session by set number', () => {
    const rows = [set('w1', 9, 2, 80, 6), set('w1', 9, 1, 80, 8)];
    const [group] = [...groupSetsBySessionNewestFirst(rows).values()];
    expect(group.reps).toEqual([8, 6]);
    expect(group.weight).toBe(80);
  });

  it('breaks completedAt ties deterministically without mixing sessions', () => {
    const rows = [set('session-100-a', 9, 1, 60, 10), set('session-200-b', 9, 1, 65, 8), set('session-100-a', 9, 2, 60, 9)];
    const groups = [...groupSetsBySessionNewestFirst(rows).entries()];
    expect(groups.map(([id]) => id)).toEqual(['session-200-b', 'session-100-a']);
    expect(groups[1][1].reps).toEqual([10, 9]);
  });
});
