import { judge, linkPrevious, progressed, sessionsNewestFirst, suggestNextWeight, summarizeWork, weightStep, type ProgSet } from '../progression';

let n = 0;
const at = (day: number) => new Date(2026, 10, day, 18);
/** A session's sets: [weight, reps, rir?][] on a workout day name. */
const session = (id: string, name: string, day: number, sets: [number, number, number?][], warmups: [number, number][] = []): ProgSet[] => [
  ...warmups.map(([weight, reps], i) => ({ sessionId: id, setNumber: i + 1, weight, reps, completedAt: at(day), templateName: name, isWarmup: true })),
  ...sets.map(([weight, reps, rir], i) => ({
    sessionId: id,
    setNumber: warmups.length + i + 1,
    weight,
    reps,
    rir: rir ?? null,
    completedAt: at(day),
    templateName: name,
    id: `x${n++}`,
  })),
];

describe('summarizeWork', () => {
  it('uses the heaviest working set, leaving out warm-ups and failed sets', () => {
    const w = summarizeWork([
      { setNumber: 1, weight: 40, reps: 10, isWarmup: true },
      { setNumber: 2, weight: 80, reps: 8 },
      { setNumber: 3, weight: 80, reps: 7 },
      { setNumber: 4, weight: 90, reps: 0 },
      { setNumber: 5, weight: 70, reps: 10 },
    ]);
    expect(w).toMatchObject({ weight: 80, reps: [8, 7], totalReps: 15 });
  });

  it('averages effort only when every working set at the weight is rated', () => {
    expect(summarizeWork([{ setNumber: 1, weight: 80, reps: 8, rir: 2 }, { setNumber: 2, weight: 80, reps: 8, rir: 1 }])!.avgRir).toBe(1.5);
    expect(summarizeWork([{ setNumber: 1, weight: 80, reps: 8, rir: 2 }, { setNumber: 2, weight: 80, reps: 8 }])!.avgRir).toBeNull();
  });

  it('has no work for a session of warm-ups only, and handles bodyweight', () => {
    expect(summarizeWork([{ setNumber: 1, weight: 40, reps: 10, isWarmup: true }])).toBeNull();
    expect(summarizeWork([{ setNumber: 1, weight: 0, reps: 12 }, { setNumber: 2, weight: 0, reps: 10 }])).toMatchObject({ weight: 0, totalReps: 22 });
  });
});

describe('comparing sessions', () => {
  it('links each session to the previous one on its day, else the previous one', () => {
    const s = sessionsNewestFirst([
      ...session('a1', 'Upper A', 1, [[80, 8]]),
      ...session('b1', 'Upper B', 3, [[60, 10]]),
      ...session('a2', 'Monday - Upper A', 8, [[80, 9]]),
      ...session('c1', 'Pull', 9, [[50, 10]]),
    ]);
    expect(s.map(x => x.sessionId)).toEqual(['c1', 'a2', 'b1', 'a1']);
    // c1: no Pull before → next older (a2); a2 → a1 (same day, skipping b1); b1 → a1; a1 → none
    expect(linkPrevious(s)).toEqual([1, 3, 3, -1]);
  });

  it('heavier, more reps, or the same reps rated easier is progress; lighter or fewer is not', () => {
    const w = (weight: number, reps: number, rir: number | null = null) =>
      ({ weight, totalReps: reps, avgRir: rir }) as Parameters<typeof progressed>[0];
    expect(progressed(w(80, 24), w(82.5, 18))).toBe(true);
    expect(progressed(w(80, 20), w(80, 22))).toBe(true);
    expect(progressed(w(80, 22, 0), w(80, 22, 2))).toBe(true);
    expect(progressed(w(80, 22, 2), w(80, 22, 0))).toBe(false);
    expect(progressed(w(80, 22), w(80, 22))).toBe(false);
    expect(progressed(w(80, 22), w(75, 24))).toBe(false);
    // A pound value stored to 3 decimals is the same weight
    expect(progressed(w(81.647, 20), w(81.65, 20))).toBe(false);
  });
});

describe('judge', () => {
  it('is ready to add weight when every working set reached the top of the range (warm-ups ignored)', () => {
    const s = sessionsNewestFirst(session('a', 'Upper', 1, [[80, 12], [80, 12]], [[40, 5]]));
    expect(judge(s, 12)).toMatchObject({ status: 'progressing', readyToIncrease: true });
    expect(judge(s, 15)).toMatchObject({ readyToIncrease: false });
  });

  it('a back-off set at a lighter weight doesn’t block "ready"', () => {
    const s = sessionsNewestFirst(session('a', 'Upper', 1, [[80, 12], [80, 12], [70, 9]]));
    expect(judge(s, 12).readyToIncrease).toBe(true);
  });

  it('a single worse session is holding; three at one weight without progress is stalled', () => {
    const two = sessionsNewestFirst([...session('a', 'Upper', 1, [[80, 9]]), ...session('b', 'Upper', 8, [[80, 8]])]);
    expect(judge(two, 12).status).toBe('maintaining');
    const three = sessionsNewestFirst([...session('a', 'Upper', 1, [[80, 9]]), ...session('b', 'Upper', 8, [[80, 9]]), ...session('c', 'Upper', 15, [[80, 8]])]);
    expect(judge(three, 12)).toMatchObject({ status: 'stalled', sessionsAtWeight: 3 });
    // More reps on the third session is progress, not a stall
    const up = sessionsNewestFirst([...session('a', 'Upper', 1, [[80, 9]]), ...session('b', 'Upper', 8, [[80, 9]]), ...session('c', 'Upper', 15, [[80, 10]])]);
    expect(judge(up, 12).status).toBe('progressing');
  });

  it('counts the stall along the same workout day, so another day’s session doesn’t break it', () => {
    const s = sessionsNewestFirst([
      ...session('a1', 'Upper A', 1, [[80, 9]]),
      ...session('b1', 'Upper B', 3, [[60, 12]]),
      ...session('a2', 'Upper A', 8, [[80, 9]]),
      ...session('a3', 'Upper A', 15, [[80, 9]]),
    ]);
    expect(judge(s, 12)).toMatchObject({ status: 'stalled', sessionsAtWeight: 3 });
  });

  it('judges a given session of the list, and nothing without sessions', () => {
    const s = sessionsNewestFirst([...session('a', 'Upper', 1, [[80, 8]]), ...session('b', 'Upper', 8, [[82.5, 6]])]);
    expect(judge(s, 12, 0).status).toBe('progressing');
    expect(judge([], 12)).toMatchObject({ status: 'maintaining', readyToIncrease: false, previous: -1 });
  });
});

describe('suggestNextWeight', () => {
  it('adds one step on the step grid for the equipment', () => {
    expect(suggestNextWeight(80, 'barbell', 'kg')).toEqual({ kg: 82.5, display: 82.5, increase: 2.5 });
    expect(suggestNextWeight(81, 'machine', 'kg')).toMatchObject({ display: 82.5, increase: 1.5 });
    expect(suggestNextWeight(22, 'dumbbell', 'kg')).toMatchObject({ display: 24, increase: 2 });
    expect(suggestNextWeight(15, 'cable', 'kg')).toMatchObject({ display: 17.5 });
  });

  it('works in pounds and returns kg to store', () => {
    // 135 lb stored as kg
    const r = suggestNextWeight(61.235, 'barbell', 'lbs')!;
    expect(r.display).toBe(140);
    expect(r.kg).toBeCloseTo(63.503, 2);
    expect(weightStep('dumbbell', 'lbs')).toBe(5);
  });

  it('suggests no weight for bodyweight or no load', () => {
    expect(suggestNextWeight(0, 'barbell', 'kg')).toBeNull();
    expect(suggestNextWeight(10, 'bodyweight', 'kg')).toBeNull();
  });
});

describe('a failed set', () => {
  it('at the working weight means the top of the range wasn’t reached on every set', () => {
    const s = sessionsNewestFirst(session('a', 'Upper', 1, [[100, 12], [100, 12], [100, 0]]));
    expect(judge(s, 12).readyToIncrease).toBe(false);
  });
});
