import { pickLatestSessionSets } from '../queries';

jest.mock('@/db', () => ({ db: {} }));

describe('pickLatestSessionSets', () => {
  it('keeps only the newest session per exercise, in set order', () => {
    const rows = [
      { exerciseId: 'bench', sessionId: 's2', weight: 82.5, reps: 6 },
      { exerciseId: 'bench', sessionId: 's2', weight: 80, reps: 8 },
      { exerciseId: 'squat', sessionId: 's2', weight: 100, reps: 5 },
      { exerciseId: 'bench', sessionId: 's1', weight: 80, reps: 7 },
      { exerciseId: 'row', sessionId: 's1', weight: 60, reps: 10 },
    ];
    const result = pickLatestSessionSets(rows);
    expect(result.get('bench')).toEqual([{ weight: 82.5, reps: 6 }, { weight: 80, reps: 8 }]);
    expect(result.get('squat')).toEqual([{ weight: 100, reps: 5 }]);
    expect(result.get('row')).toEqual([{ weight: 60, reps: 10 }]);
  });

  it('returns an empty map for no rows', () => {
    expect(pickLatestSessionSets([]).size).toBe(0);
  });
});
