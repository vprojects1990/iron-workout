import { bestsOf, beats, detectPR, roundHalf } from '../records';

describe('bestsOf', () => {
  it('finds the heaviest weight', () => {
    expect(bestsOf([{ weight: 80, reps: 10 }, { weight: 90, reps: 2 }])).toEqual({
      maxWeight: 90,
    });
  });

  it('is null without weighted sets', () => {
    expect(bestsOf([])).toBeNull();
    expect(bestsOf([{ weight: 0, reps: 12 }])).toBeNull();
  });

  it('counts a high-rep set for weight', () => {
    expect(bestsOf([{ weight: 50, reps: 20 }])).toEqual({ maxWeight: 50 });
  });
});

describe('beats', () => {
  it('requires an increase in weight', () => {
    expect(beats({ maxWeight: 100 }, { maxWeight: 95 })).toBe('weight');
    expect(beats({ maxWeight: 90 }, { maxWeight: 95 })).toBeNull();
    expect(beats({ maxWeight: 95 }, { maxWeight: 95 })).toBeNull();
  });

  it('ignores lighter lifts', () => {
    // History is only 40 × 20: a lighter 30 × 10 isn't a record
    expect(beats({ maxWeight: 30 }, { maxWeight: 40 })).toBeNull();
  });

  it('ignores the same load logged in kg one time and lbs the next', () => {
    expect(beats({ maxWeight: 100.018 }, { maxWeight: 100 })).toBeNull();
  });
});

describe('detectPR', () => {
  const previous = { maxWeight: 80 }; // best was 80 × 8

  it('celebrates a heavier set', () => {
    expect(detectPR({ weight: 82.5, reps: 5 }, previous, [])).toBe('weight');
  });

  it('ignores additional reps at the same weight', () => {
    expect(detectPR({ weight: 80, reps: 10 }, previous, [])).toBeNull();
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
