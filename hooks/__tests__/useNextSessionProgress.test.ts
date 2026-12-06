import { renderHook, waitFor } from '@testing-library/react-native';

const mockExercises: Record<string, { exerciseId: string; name: string; equipment: string; primaryMuscle: string; targetRepMin: number | null; targetRepMax: number | null }[]> = {
  upper: [{ exerciseId: 'bench', name: 'Bench', equipment: 'barbell', primaryMuscle: 'chest', targetRepMin: 8, targetRepMax: 12 }],
  lower: [{ exerciseId: 'squat', name: 'Squat', equipment: 'barbell', primaryMuscle: 'quads', targetRepMin: 5, targetRepMax: 8 }],
  empty: [],
};

jest.mock('@/db/queries', () => ({
  fetchTemplateExercisesWithDetails: (id: string) => mockExercises[id] ?? [],
  fetchExercisesByIds: jest.fn(),
}));
jest.mock('@/db', () => ({
  db: {
    select: () => ({
      from: () => ({
        innerJoin: () => ({ where: async () => [] }),
        // The workout's name, for its day
        where: () => ({ limit: async () => [{ name: 'Upper A' }] }),
      }),
    }),
  },
}));
jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));

import { useNextSessionProgress } from '../useNextSessionProgress';

describe('useNextSessionProgress', () => {
  it('never shows the previous workout’s lifts after the workout changes', async () => {
    const { result, rerender } = renderHook(({ id }: { id: string | null }) => useNextSessionProgress(id), {
      initialProps: { id: 'upper' as string | null },
    });
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.progress.map(p => p.exerciseId)).toEqual(['bench']);

    rerender({ id: 'lower' });
    // Straight after the change: not loaded, and nothing from Upper
    expect(result.current.loaded).toBe(false);
    expect(result.current.progress).toEqual([]);
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.progress.map(p => p.exerciseId)).toEqual(['squat']);
  });

  it('reports a workout with no exercises so the section can hide', async () => {
    const { result } = renderHook(() => useNextSessionProgress('empty'));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.exerciseCount).toBe(0);
  });

  it('does nothing without a workout', async () => {
    const { result } = renderHook(() => useNextSessionProgress(null));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.progress).toEqual([]);
  });
});
