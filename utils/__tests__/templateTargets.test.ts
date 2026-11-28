import {
  DEFAULT_TARGETS,
  formatTargets,
  validateTargets,
  startingSetCount,
  TARGET_LIMITS,
  toSaveRows,
  hasTargets,
} from '../templateTargets';

describe('DEFAULT_TARGETS', () => {
  it('is 3 sets of 8–12', () => {
    expect(DEFAULT_TARGETS).toEqual({ targetSets: 3, targetRepMin: 8, targetRepMax: 12 });
  });
});

describe('formatTargets', () => {
  it('formats sets and a rep range', () => {
    expect(formatTargets({ targetSets: 3, targetRepMin: 8, targetRepMax: 12 })).toBe('3 × 8–12');
  });

  it('shows a single rep count when min and max match', () => {
    expect(formatTargets({ targetSets: 5, targetRepMin: 5, targetRepMax: 5 })).toBe('5 × 5');
  });

  it('copes with partly set targets', () => {
    expect(formatTargets({ targetSets: 4, targetRepMin: null, targetRepMax: null })).toBe('4 sets');
    expect(formatTargets({ targetSets: null, targetRepMin: 8, targetRepMax: 12 })).toBe('8–12 reps');
  });

  it('prompts when nothing is set', () => {
    expect(formatTargets({ targetSets: null, targetRepMin: null, targetRepMax: null })).toBe('Set targets');
  });
});

describe('validateTargets', () => {
  it('accepts the defaults and the limits', () => {
    expect(validateTargets(DEFAULT_TARGETS)).toBeNull();
    expect(
      validateTargets({ targetSets: TARGET_LIMITS.setsMax, targetRepMin: 1, targetRepMax: TARGET_LIMITS.repsMax })
    ).toBeNull();
  });

  it('rejects out-of-range or fractional values', () => {
    expect(validateTargets({ targetSets: 0, targetRepMin: 8, targetRepMax: 12 })).toMatch(/sets/i);
    expect(validateTargets({ targetSets: 11, targetRepMin: 8, targetRepMax: 12 })).toMatch(/sets/i);
    expect(validateTargets({ targetSets: 3, targetRepMin: 0, targetRepMax: 12 })).toMatch(/reps/i);
    expect(validateTargets({ targetSets: 3, targetRepMin: 8, targetRepMax: 31 })).toMatch(/reps/i);
    expect(validateTargets({ targetSets: 2.5, targetRepMin: 8, targetRepMax: 12 })).toMatch(/sets/i);
  });

  it('rejects a minimum above the maximum', () => {
    expect(validateTargets({ targetSets: 3, targetRepMin: 12, targetRepMax: 8 })).toMatch(/more than/i);
  });
});

describe('startingSetCount', () => {
  it('uses the template target when there is one', () => {
    expect(startingSetCount(4, 2)).toBe(4);
    expect(startingSetCount(3, 5)).toBe(3);
    expect(startingSetCount(100, 0)).toBe(10);
  });

  it('falls back to last session, and to one set', () => {
    expect(startingSetCount(null, 5)).toBe(5);
    expect(startingSetCount(null, 0)).toBe(1);
    expect(startingSetCount(undefined, 0)).toBe(1);
  });
});

describe('toSaveRows', () => {
  it('keeps each exercise’s targets, including empty ones, in order', () => {
    const rows = toSaveRows([
      { exerciseId: 'bench', name: 'Bench', targetSets: 4, targetRepMin: 6, targetRepMax: 8 },
      { exerciseId: 'fly', name: 'Fly', targetSets: null, targetRepMin: null, targetRepMax: null },
    ]);
    expect(rows).toEqual([
      { exerciseId: 'bench', targetSets: 4, targetRepMin: 6, targetRepMax: 8 },
      { exerciseId: 'fly', targetSets: null, targetRepMin: null, targetRepMax: null },
    ]);
  });
});

describe('hasTargets', () => {
  it('is true when anything is set', () => {
    expect(hasTargets({ targetSets: null, targetRepMin: null, targetRepMax: null })).toBe(false);
    expect(hasTargets({ targetSets: 3, targetRepMin: null, targetRepMax: null })).toBe(true);
  });
});
