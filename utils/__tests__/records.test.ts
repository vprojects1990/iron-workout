import { e1rm, bestsOf, beats, detectPR, roundHalf, E1RM_MAX_REPS } from '../records';

describe('e1rm (Epley)', () => {
  it('estimates a 1-rep max', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 2);
    expect(e1rm(80, 8)).toBeCloseTo(101.33, 2);
  });

  it('ignores sets it cannot estimate well', () => {
    expect(e1rm(100, E1RM_MAX_REPS + 1)).toBeNull();
    expect(e1rm(0, 10)).toBeNull();
    expect(e1rm(100, 0)).toBeNull();
    expect(e1rm(100, 2.5)).toBeNull();
  });
});

describe('bestsOf', () => {
  it('finds the heaviest weight and best estimate separately', () => {
    // 80 × 10 has the best estimate (106.7); 90 × 2 is the heaviest
    expect(bestsOf([{ weight: 80, reps: 10 }, { weight: 90, reps: 2 }])).toEqual({
      maxWeight: 90,
      maxE1rm: expect.closeTo(106.67, 2),
    });
  });

  it('is null without weighted sets', () => {
    expect(bestsOf([])).toBeNull();
    expect(bestsOf([{ weight: 0, reps: 12 }])).toBeNull();
  });

  it('counts a high-rep set for weight but not for the estimate', () => {
    expect(bestsOf([{ weight: 50, reps: 20 }])).toEqual({ maxWeight: 50, maxE1rm: 0 });
  });
});

describe('beats', () => {
  it('prefers a weight PR, then an estimate PR', () => {
    expect(beats({ maxWeight: 100, maxE1rm: 100 }, { maxWeight: 95, maxE1rm: 120 })).toBe('weight');
    expect(beats({ maxWeight: 90, maxE1rm: 125 }, { maxWeight: 95, maxE1rm: 120 })).toBe('e1rm');
    expect(beats({ maxWeight: 95, maxE1rm: 120 }, { maxWeight: 95, maxE1rm: 120 })).toBeNull();
  });

  it('has no e1RM PR when nothing earlier could be estimated', () => {
    // History is only 40 × 20: a lighter 30 × 10 isn't a record
    expect(beats({ maxWeight: 30, maxE1rm: 40 }, { maxWeight: 40, maxE1rm: 0 })).toBeNull();
  });

  it('ignores the same load logged in kg one time and lbs the next', () => {
    expect(beats({ maxWeight: 100.018, maxE1rm: 0 }, { maxWeight: 100, maxE1rm: 0 })).toBeNull();
  });
});

describe('detectPR', () => {
  const previous = { maxWeight: 80, maxE1rm: 80 * (1 + 8 / 30) }; // best was 80 × 8

  it('celebrates a heavier set', () => {
    expect(detectPR({ weight: 82.5, reps: 5 }, previous, [])).toBe('weight');
  });

  it('celebrates more reps at the same weight (estimated 1RM)', () => {
    expect(detectPR({ weight: 80, reps: 10 }, previous, [])).toBe('e1rm');
  });

  it('does not celebrate an equal or weaker set', () => {
    expect(detectPR({ weight: 80, reps: 8 }, previous, [])).toBeNull();
    expect(detectPR({ weight: 75, reps: 8 }, previous, [])).toBeNull();
  });

  it('never celebrates a first-ever session or a bodyweight set', () => {
    expect(detectPR({ weight: 100, reps: 5 }, null, [])).toBeNull();
    expect(detectPR({ weight: 0, reps: 20 }, previous, [])).toBeNull();
  });

  it('celebrates once per exercise per workout', () => {
    const earlierPR = [{ weight: 82.5, reps: 5 }];
    expect(detectPR({ weight: 85, reps: 5 }, previous, earlierPR)).toBeNull();
  });

  it('still celebrates when earlier sets this workout were not PRs', () => {
    expect(detectPR({ weight: 85, reps: 3 }, previous, [{ weight: 70, reps: 8 }])).toBe('weight');
  });
});

describe('roundHalf', () => {
  it('rounds to the nearest 0.5', () => {
    expect(roundHalf(106.67)).toBe(106.5);
    expect(roundHalf(101.33)).toBe(101.5);
    expect(roundHalf(100)).toBe(100);
  });
});
