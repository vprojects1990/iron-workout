import { workingSetProgress, sessionRecords, volumeComparison } from '../sessionSummary';

const set = (weight: number | null, reps: number | null, completed = true, isWarmup = false) => ({ weight, reps, completed, isWarmup });
const ex = (exerciseId: string, sets: ReturnType<typeof set>[], name = exerciseId) => ({ exerciseId, name, sets });

describe('workingSetProgress', () => {
  it('counts working sets only', () => {
    const p = workingSetProgress([
      ex('bench', [set(40, 8, true, true), set(80, 8), set(null, null, false)]),
      ex('row', [set(60, 10), set(null, null, false), set(null, null, false)]),
    ]);
    expect(p).toEqual({ done: 2, total: 5 });
  });

  it('is zero of zero for an empty workout', () => {
    expect(workingSetProgress([])).toEqual({ done: 0, total: 0 });
  });
});

describe('sessionRecords', () => {
  const bests = new Map([
    ['bench', { maxWeight: 80, maxE1rm: 100 }],
    ['row', { maxWeight: 70, maxE1rm: 90 }],
  ]);

  it('lists a new heaviest weight', () => {
    expect(sessionRecords([ex('bench', [set(82.5, 3)], 'Bench Press')], bests)).toEqual([
      { exerciseId: 'bench', exerciseName: 'Bench Press', kind: 'weight', valueKg: 82.5 },
    ]);
  });

  it('lists a new best estimated 1-rep max when the weight is not new', () => {
    const [r] = sessionRecords([ex('bench', [set(80, 9)])], bests);
    expect(r?.kind).toBe('e1rm');
    expect(r?.valueKg).toBeCloseTo(104);
  });

  it('ignores warm-ups, open sets and lifts with no history', () => {
    expect(
      sessionRecords(
        [ex('bench', [set(100, 1, true, true), set(100, 1, false)]), ex('squat', [set(140, 5)])],
        bests
      )
    ).toEqual([]);
  });

  it('counts an exercise on two cards once', () => {
    const records = sessionRecords([ex('bench', [set(82.5, 3)]), ex('bench', [set(85, 2)])], bests);
    expect(records).toHaveLength(1);
    expect(records[0]?.valueKg).toBe(85);
  });

  it('prefers a new weight over a new estimate, and ignores the same load logged in another unit', () => {
    expect(sessionRecords([ex('bench', [set(82.5, 10)])], bests)[0]?.kind).toBe('weight');
    // 220.5 lb = 80.017 kg: rounding noise, not a record
    expect(sessionRecords([ex('bench', [set(80.017, 1)])], bests)).toEqual([]);
  });

  it('sets no estimate record when no earlier set could be estimated', () => {
    expect(sessionRecords([ex('curl', [set(10, 10)])], new Map([['curl', { maxWeight: 12, maxE1rm: 0 }]]))).toEqual([]);
  });

  it('is empty before bests have loaded', () => {
    expect(sessionRecords([ex('bench', [set(200, 1)])], null)).toEqual([]);
  });
});

describe('volumeComparison', () => {
  const previous = new Map([
    ['bench', [{ weight: 20, reps: 10, isWarmup: true }, { weight: 80, reps: 8 }, { weight: 80, reps: 8 }]],
    ['row', [{ weight: 60, reps: 10 }]],
  ]);

  it('compares working volume on lifts done both times', () => {
    const c = volumeComparison(
      [ex('bench', [set(40, 10, true, true), set(80, 8), set(80, 8), set(80, 6)]), ex('curl', [set(15, 12)])],
      previous
    );
    // Bench 80×8 + 80×8 + 80×6 = 1760 now vs 1280 before; curl has no last time, row was not done
    expect(c).toEqual({ currentKg: 1760, previousKg: 1280, deltaKg: 480, exercises: 1 });
  });

  it('merges a lift on two cards and skips one done with bodyweight this time', () => {
    const c = volumeComparison(
      [ex('bench', [set(80, 8)]), ex('bench', [set(80, 8)]), ex('row', [set(0, 12)])],
      previous
    );
    expect(c).toEqual({ currentKg: 1280, previousKg: 1280, deltaKg: 0, exercises: 1 });
  });

  it('is null when nothing compares', () => {
    expect(volumeComparison([ex('curl', [set(15, 12)])], previous)).toBeNull();
    expect(volumeComparison([ex('pullup', [set(0, 10)])], new Map([['pullup', [{ weight: 0, reps: 8 }]]]))).toBeNull();
  });
});
