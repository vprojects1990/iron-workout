jest.mock('@/db', () => ({ db: {} }));

import { toExerciseSettings } from '../exercisePreferences';

describe('toExerciseSettings', () => {
  it('uses remembered rest and unit', () => {
    expect(toExerciseSettings({ exerciseId: 'b', restSeconds: 120, weightUnit: 'lbs' })).toEqual({
      restSecondsOverride: 120,
      weightUnitOverride: 'lbs',
    });
  });

  it('falls back to the defaults for missing or unknown values', () => {
    expect(toExerciseSettings(undefined)).toEqual({ restSecondsOverride: null, weightUnitOverride: null });
    expect(toExerciseSettings({ exerciseId: 'b', restSeconds: 45, weightUnit: 'stone' })).toEqual({
      restSecondsOverride: null,
      weightUnitOverride: null,
    });
  });
});
