import { estimateMinutes, describeWorkoutSize } from '../workoutEstimate';

describe('estimateMinutes', () => {
  it('is the median, rounded to the nearest 5 minutes', () => {
    expect(estimateMinutes([50 * 60, 62 * 60, 54 * 60])).toBe(55);
    expect(estimateMinutes([40 * 60, 50 * 60])).toBe(45);
  });

  it('ignores a session that ran very long once', () => {
    expect(estimateMinutes([50 * 60, 52 * 60, 300 * 60])).toBe(50);
  });

  it('is at least 5 and null without history', () => {
    expect(estimateMinutes([60])).toBe(5);
    expect(estimateMinutes([])).toBeNull();
    expect(estimateMinutes([0, -5, NaN])).toBeNull();
  });
});

describe('describeWorkoutSize', () => {
  it('lists exercises, sets and time', () => {
    expect(describeWorkoutSize(6, { sets: 18, minutes: 55 })).toBe('6 exercises · 18 sets · about 55 min');
  });

  it('leaves out what is not known', () => {
    expect(describeWorkoutSize(1, null)).toBe('1 exercise');
    expect(describeWorkoutSize(4, { sets: 12, minutes: null })).toBe('4 exercises · 12 sets');
  });
});
