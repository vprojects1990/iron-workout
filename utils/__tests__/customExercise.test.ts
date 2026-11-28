import {
  cleanName,
  nameKey,
  titleCase,
  findNameMatches,
  validateCustomExercise,
  MAX_EXERCISE_NAME,
} from '../customExercise';

const bank = [
  { id: 'bb-bench', name: 'Bench Press', equipment: 'barbell', primaryMuscle: 'chest' },
  { id: 'db-bench', name: 'Bench Press', equipment: 'dumbbell', primaryMuscle: 'chest' },
  { id: 'custom-1', name: 'Landmine Press', equipment: 'barbell', primaryMuscle: 'shoulders' },
];

const valid = { name: 'Cable Y Raise', primaryMuscle: 'shoulders', equipment: 'cable' };

describe('names', () => {
  it('trims and collapses spaces', () => {
    expect(cleanName('  Cable   Y  Raise ')).toBe('Cable Y Raise');
  });

  it('title-cases the name carried over from the search', () => {
    expect(titleCase('landmine  press')).toBe('Landmine Press');
    expect(titleCase('t-bar row')).toBe('T-bar Row');
    expect(titleCase('DB press')).toBe('DB Press');
  });

  it('compares names ignoring case and spacing', () => {
    expect(nameKey('  Bench   PRESS ')).toBe('bench press');
  });
});

describe('validateCustomExercise', () => {
  it('accepts a complete, new exercise and returns the cleaned name', () => {
    expect(validateCustomExercise({ ...valid, name: '  Cable  Y Raise ' }, bank)).toEqual({
      ok: true,
      value: { name: 'Cable Y Raise', primaryMuscle: 'shoulders', equipment: 'cable' },
    });
  });

  it('rejects an empty name and enforces the length limit', () => {
    expect(validateCustomExercise({ ...valid, name: '   ' }, bank)).toMatchObject({ ok: false, field: 'name', reason: 'empty' });
    expect(validateCustomExercise({ ...valid, name: 'x'.repeat(MAX_EXERCISE_NAME) }, bank).ok).toBe(true);
    expect(validateCustomExercise({ ...valid, name: 'x'.repeat(MAX_EXERCISE_NAME + 1) }, bank)).toMatchObject({
      ok: false,
      reason: 'tooLong',
    });
  });

  it('rejects a missing or unknown muscle or equipment', () => {
    expect(validateCustomExercise({ ...valid, primaryMuscle: null }, bank)).toMatchObject({ field: 'primaryMuscle' });
    expect(validateCustomExercise({ ...valid, primaryMuscle: 'neck' }, bank)).toMatchObject({ field: 'primaryMuscle' });
    expect(validateCustomExercise({ ...valid, primaryMuscle: 'toString' }, bank)).toMatchObject({ field: 'primaryMuscle' });
    expect(validateCustomExercise({ ...valid, equipment: null }, bank)).toMatchObject({ field: 'equipment' });
    expect(validateCustomExercise({ ...valid, equipment: 'kettlebell' }, bank)).toMatchObject({ field: 'equipment' });
  });

  it('rejects a duplicate name and equipment, ignoring case and spaces', () => {
    expect(validateCustomExercise({ name: ' bench   PRESS ', primaryMuscle: 'chest', equipment: 'barbell' }, bank)).toEqual({
      ok: false,
      field: 'name',
      reason: 'duplicate',
      message: 'You already have Bench Press (Barbell)',
    });
  });

  it('treats a stored name with extra inner spaces as the same name', () => {
    const messy = [{ id: 'c2', name: 'Cable  Fly', equipment: 'cable', primaryMuscle: 'chest' }];
    expect(validateCustomExercise({ name: 'cable fly', primaryMuscle: 'chest', equipment: 'cable' }, messy)).toMatchObject({
      reason: 'duplicate',
    });
  });

  it('allows the same name with different equipment', () => {
    expect(validateCustomExercise({ name: 'Bench Press', primaryMuscle: 'chest', equipment: 'machine' }, bank).ok).toBe(true);
  });
});

describe('findNameMatches', () => {
  it('returns every exercise with that name, built-in or custom', () => {
    expect(findNameMatches('bench press', bank).map(e => e.id)).toEqual(['bb-bench', 'db-bench']);
    expect(findNameMatches('LANDMINE press', bank).map(e => e.id)).toEqual(['custom-1']);
    expect(findNameMatches('', bank)).toEqual([]);
    expect(findNameMatches('Bench', bank)).toEqual([]);
  });
});
