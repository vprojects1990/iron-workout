import { describeProgress } from '../describeProgress';
import type { ExerciseProgress } from '@/hooks/useProgressiveOverload';

const base: ExerciseProgress = {
  exerciseId: 'bench', exerciseName: 'Bench Press', equipment: 'barbell', primaryMuscle: 'chest',
  targetRepMin: 8, targetRepMax: 12, currentWeight: 82.5, lastSessionReps: [7, 7, 6], previousSessionReps: [8, 8, 8],
  status: 'progressing', sessionsAtCurrentWeight: 1, readyToIncrease: false, sourceWorkouts: [],
  previousWeight: 80, weightTrend: [77.5, 80, 82.5],
};

describe('describeProgress', () => {
  it('explains a weight increase', () => {
    const d = describeProgress(base, 'kg');
    expect(d).toMatchObject({ label: 'Progressing', tone: 'progress', reason: 'Up from 80 kg last time.', needsAttention: false });
    expect(d.trend).toBe('77.5 → 80 → 82.5 kg');
  });

  it('flags ready-to-increase as needing attention', () => {
    const d = describeProgress({ ...base, readyToIncrease: true }, 'kg');
    expect(d).toMatchObject({ label: 'Add weight', needsAttention: true });
    expect(d.reason).toContain('Hit 12 reps on every set at 82.5 kg');
  });

  it('describes a stall in amber, not as an error', () => {
    const d = describeProgress({ ...base, status: 'stalled', sessionsAtCurrentWeight: 3, previousWeight: 82.5 }, 'kg');
    expect(d).toMatchObject({ label: 'Stalled', tone: 'attention', needsAttention: true });
    expect(d.reason).toContain('3 sessions at 82.5 kg');
  });

  it('converts to lbs', () => {
    expect(describeProgress(base, 'lbs').trend).toBe('170.9 → 176.4 → 181.9 lbs');
  });

  it('handles no data', () => {
    expect(describeProgress({ ...base, currentWeight: null, weightTrend: [] }, 'kg')).toMatchObject({ label: 'No data', trend: null });
  });
});
