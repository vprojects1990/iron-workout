import { matchPreviousSets, setLabels } from '../previousSets';

const prev = [
  { weight: 40, reps: 10, isWarmup: true },
  { weight: 80, reps: 8 },
  { weight: 80, reps: 7 },
];

describe('matchPreviousSets', () => {
  it('lines up warm-ups with warm-ups and working sets with working sets', () => {
    const out = matchPreviousSets([{ isWarmup: true }, {}, {}], prev);
    expect(out.map(p => p?.weight)).toEqual([40, 80, 80]);
    expect(out.map(p => p?.reps)).toEqual([10, 8, 7]);
  });

  it('never gives a working set last time’s warm-up, or the other way round', () => {
    // No warm-up today: the first working set still gets last time's first working set
    expect(matchPreviousSets([{}, {}], prev).map(p => p?.weight)).toEqual([80, 80]);
    // Two warm-ups today, one last time: the second has no previous
    expect(matchPreviousSets([{ isWarmup: true }, { isWarmup: true }, {}], prev).map(p => p?.weight)).toEqual([40, undefined, 80]);
  });

  it('handles more sets than last time, and no history', () => {
    expect(matchPreviousSets([{}, {}, {}], prev).map(p => p?.reps)).toEqual([8, 7, undefined]);
    expect(matchPreviousSets([{}, {}], undefined)).toEqual([undefined, undefined]);
  });
});

describe('setLabels', () => {
  it('shows W for warm-ups and numbers working sets from 1', () => {
    expect(setLabels([{ isWarmup: true }, {}, {}, { isWarmup: true }, {}])).toEqual(['W', '1', '2', 'W', '3']);
  });
});
