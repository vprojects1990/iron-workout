/**
 * createCustomExercise never trusts the form: it re-validates against a fresh read of the
 * database before inserting.
 */
const mockRows: Array<{ id: string; name: string; equipment: string; primaryMuscle: string; isCustom: boolean }> = [];
const mockValues = jest.fn();
const mockRun = jest.fn();

jest.mock('@/db', () => ({
  db: {
    select: jest.fn(() => ({ from: jest.fn(() => ({ all: jest.fn(() => mockRows) })) })),
    insert: jest.fn(() => ({
      values: (v: unknown) => {
        mockValues(v);
        return { run: mockRun };
      },
    })),
  },
}));

import { createCustomExercise, CustomExerciseError } from '../useWorkoutTemplates';
import { db } from '@/db';

beforeEach(() => {
  mockRows.length = 0;
  mockValues.mockClear();
  mockRun.mockClear();
  (db.insert as jest.Mock).mockClear();
});

describe('createCustomExercise', () => {
  it('inserts a custom row with a custom- id and returns it', () => {
    const created = createCustomExercise({ name: '  Landmine  Press ', primaryMuscle: 'shoulders', equipment: 'barbell' });

    expect(created).toEqual({
      id: 'custom-00000000-0000-0000-0000-000000000000',
      name: 'Landmine Press',
      primaryMuscle: 'shoulders',
      equipment: 'barbell',
      isCustom: true,
    });
    expect(mockValues).toHaveBeenCalledWith({ ...created, secondaryMuscles: null });
    expect(mockRun).toHaveBeenCalledTimes(1);
  });

  it('rejects a duplicate that is already in the database, without inserting', () => {
    mockRows.push({ id: 'custom-old', name: 'Landmine Press', equipment: 'barbell', primaryMuscle: 'shoulders', isCustom: true });

    expect(() => createCustomExercise({ name: 'landmine press', primaryMuscle: 'shoulders', equipment: 'barbell' })).toThrow(
      CustomExerciseError
    );
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('rejects input the form should never send (unknown muscle, over-long name)', () => {
    expect(() => createCustomExercise({ name: 'X', primaryMuscle: 'neck', equipment: 'barbell' })).toThrow(CustomExerciseError);
    expect(() => createCustomExercise({ name: 'x'.repeat(61), primaryMuscle: 'chest', equipment: 'barbell' })).toThrow(
      'Keep it under 60 characters'
    );
    expect(db.insert).not.toHaveBeenCalled();
  });
});
