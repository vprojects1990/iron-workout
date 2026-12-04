import { countPRsBySession, prSetFlags, splitFilterOptions, workoutKey } from '../historyRecords';

const at = (day: number) => new Date(2026, 10, day, 18);
const log = (sessionId: string, exerciseId: string, weight: number, reps: number) => ({ sessionId, exerciseId, weight, reps });

describe('countPRsBySession', () => {
  it('never counts an exercise’s first session, then counts each exercise that beat its earlier bests', () => {
    const counts = countPRsBySession(
      [
        { id: 'b', startedAt: at(8) },
        { id: 'a', startedAt: at(1) },
        { id: 'c', startedAt: at(15) },
      ],
      [
        log('a', 'curl', 52, 7),
        log('a', 'thrust', 160, 7),
        log('b', 'curl', 58, 6), // heavier: PR
        log('b', 'thrust', 160, 7), // same: no PR
        log('b', 'press', 105, 7), // first time: no PR
        log('c', 'curl', 58, 6),
        log('c', 'thrust', 160, 9), // more reps at the same weight: e1RM PR
      ]
    );
    expect(Object.fromEntries(counts)).toEqual({ a: 0, b: 1, c: 1 });
  });

  it('judges each session only against sessions started before it', () => {
    const counts = countPRsBySession(
      [
        { id: 'a', startedAt: at(1) },
        { id: 'b', startedAt: at(1) },
      ],
      [log('a', 'curl', 50, 8), log('b', 'curl', 60, 8)]
    );
    expect(Object.fromEntries(counts)).toEqual({ a: 0, b: 0 });
  });

  it('merges sessions started at the same moment before judging later ones', () => {
    const counts = countPRsBySession(
      [
        { id: 'a', startedAt: at(1) },
        { id: 'b', startedAt: at(1) },
        { id: 'c', startedAt: at(8) },
      ],
      [log('a', 'curl', 50, 8), log('b', 'curl', 60, 8), log('c', 'curl', 55, 8)]
    );
    // 55 beats the first tied session's 50 but not the second's 60
    expect(counts.get('c')).toBe(0);
  });

  it('ignores bodyweight sets (no weight), as History’s PR tags do', () => {
    const counts = countPRsBySession(
      [
        { id: 'a', startedAt: at(1) },
        { id: 'b', startedAt: at(8) },
      ],
      [log('a', 'dip', 0, 10), log('b', 'dip', 0, 15)]
    );
    expect(Object.fromEntries(counts)).toEqual({ a: 0, b: 0 });
  });

  it('counts sessions with no sets as zero', () => {
    expect(countPRsBySession([{ id: 'a', startedAt: at(1) }], []).get('a')).toBe(0);
  });
});

describe('prSetFlags', () => {
  const previous = { maxWeight: 52, maxE1rm: 52 * (1 + 7 / 30) };

  it('marks only the first set that beat the earlier bests', () => {
    expect(prSetFlags([{ weight: 52, reps: 7 }, { weight: 58, reps: 6 }, { weight: 60, reps: 5 }], previous)).toEqual([false, true, false]);
  });

  it('marks nothing without earlier history, or when nothing beat it', () => {
    expect(prSetFlags([{ weight: 100, reps: 5 }], null)).toEqual([false]);
    expect(prSetFlags([{ weight: 50, reps: 5 }], previous)).toEqual([false]);
  });
});

describe('workout filter', () => {
  it('uses the workout name without its weekday, ignoring case', () => {
    expect(workoutKey('Thursday - Upper B')).toBe('upper b');
    expect(workoutKey('Quick Pump')).toBe('quick pump');
  });

  it('offers the split workouts once each, in split order, without weekdays', () => {
    const templates = ['Monday - Upper A', 'Tuesday - Upper B', 'Thursday - Lower A', 'Friday - Lower B', 'upper a', '  '].map(name => ({ name }));
    expect(splitFilterOptions(templates)).toEqual([
      { key: 'upper a', label: 'Upper A' },
      { key: 'upper b', label: 'Upper B' },
      { key: 'lower a', label: 'Lower A' },
      { key: 'lower b', label: 'Lower B' },
    ]);
  });

  it('offers nothing without splits', () => {
    expect(splitFilterOptions([])).toEqual([]);
  });
});
