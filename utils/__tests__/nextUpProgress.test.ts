import { describeNextUp, pickNextUpRows } from '../nextUpProgress';
import type { ExerciseProgress } from '@/hooks/useProgressiveOverload';

const session = (n: number) => ({ sessionId: `s${n}`, templateName: 'Upper', date: new Date(n * 1000), maxWeight: 0 });
const p = (over: Partial<ExerciseProgress> & { exerciseId: string }): ExerciseProgress => ({
  exerciseName: over.exerciseId,
  equipment: 'barbell',
  primaryMuscle: 'back',
  targetRepMin: 8,
  targetRepMax: 12,
  currentWeight: 70,
  lastSessionReps: [8, 8, 7],
  previousSessionReps: [8, 8, 7],
  status: 'maintaining',
  sessionsAtCurrentWeight: 2,
  readyToIncrease: false,
  sourceWorkouts: [session(1), session(2)],
  previousWeight: 70,
  weightTrend: [70, 70],
  ...over,
});

describe('describeNextUp', () => {
  it('says how long a stalled lift has been stuck', () => {
    expect(describeNextUp(p({ exerciseId: 'row', status: 'stalled', sessionsAtCurrentWeight: 3 }), 'kg')).toMatchObject({
      label: 'Stalled',
      tone: 'attention',
      detail: '70 × 8 · 3 sessions at 70 kg',
    });
  });

  it('shows where a lift moved up from', () => {
    const row = describeNextUp(p({ exerciseId: 'curl', status: 'progressing', currentWeight: 58, previousWeight: 52, lastSessionReps: [6] }), 'kg');
    expect(row).toMatchObject({ label: 'Progressing', tone: 'progress', detail: '58 × 6 · up from 52 kg' });
  });

  it('tells you to add weight once every set hit the top of the range', () => {
    const row = describeNextUp(p({ exerciseId: 'press', status: 'progressing', readyToIncrease: true, lastSessionReps: [12, 12, 12] }), 'kg');
    expect(row).toMatchObject({ label: 'Add weight', targetWeight: '72.5 kg', lastSet: '70 × 12', detail: '70 × 12 · 12 reps on every set · next 72.5 kg' });
  });

  it('uses the display unit without stray decimals', () => {
    const row = describeNextUp(p({ exerciseId: 'row', status: 'progressing', currentWeight: 81.647, previousWeight: 79.379 }), 'lbs');
    expect(row?.detail).toBe('180 × 8 · up from 175 lbs');
  });
});

describe('describeNextUp: holding', () => {
  it('only says what is certain: sessions at this weight, or the first one', () => {
    expect(describeNextUp(p({ exerciseId: 'a', sessionsAtCurrentWeight: 2 }), 'kg')?.detail).toBe('70 × 8 · 2 sessions at 70 kg');
    expect(describeNextUp(p({ exerciseId: 'b', sessionsAtCurrentWeight: 1, previousWeight: 75 }), 'kg')?.detail).toBe(
      '70 × 8 · first session at this weight'
    );
  });

  it('uses the Insights label and colour', () => {
    expect(describeNextUp(p({ exerciseId: 'a' }), 'kg')).toMatchObject({ label: 'Holding', tone: 'neutral' });
  });

  it('has a spoken version without symbols', () => {
    const row = describeNextUp(p({ exerciseId: 'row', status: 'stalled', sessionsAtCurrentWeight: 3 }), 'kg');
    expect(row?.spoken).toBe('70 kg for 8 reps, 3 sessions at 70 kg');
  });
});

describe('pickNextUpRows', () => {
  it('puts add weight and stalled first, then progressing, then holding, up to 4', () => {
    const rows = pickNextUpRows(
      [
        p({ exerciseId: 'hold1' }),
        p({ exerciseId: 'prog', status: 'progressing' }),
        p({ exerciseId: 'stall', status: 'stalled', sessionsAtCurrentWeight: 3 }),
        p({ exerciseId: 'hold2' }),
        p({ exerciseId: 'add', status: 'progressing', readyToIncrease: true }),
      ],
      'kg'
    );
    expect(rows.map(r => r.exerciseId)).toEqual(['add', 'stall', 'prog', 'hold1']);
  });

  it('leaves out lifts never logged, or logged once without hitting the top of the range', () => {
    const rows = pickNextUpRows(
      [
        p({ exerciseId: 'never', currentWeight: null, sourceWorkouts: [] }),
        p({ exerciseId: 'once', sourceWorkouts: [session(1)] }),
        p({ exerciseId: 'once-maxed', sourceWorkouts: [session(1)], readyToIncrease: true, status: 'progressing' }),
      ],
      'kg'
    );
    expect(rows.map(r => r.exerciseId)).toEqual(['once-maxed']);
  });

  it('takes a smaller cap, keeping the lifts to act on first', () => {
    const rows = pickNextUpRows(
      [
        p({ exerciseId: 'hold1' }),
        p({ exerciseId: 'prog', status: 'progressing' }),
        p({ exerciseId: 'stall', status: 'stalled', sessionsAtCurrentWeight: 3 }),
        p({ exerciseId: 'add', status: 'progressing', readyToIncrease: true }),
      ],
      'kg',
      3
    );
    expect(rows.map(r => r.exerciseId)).toEqual(['add', 'stall', 'prog']);
  });

  it('is empty when nothing has enough history', () => {
    expect(pickNextUpRows([p({ exerciseId: 'once', sourceWorkouts: [session(1)] })], 'kg')).toEqual([]);
  });
});
