jest.mock('@/db', () => ({ db: {} }));
jest.mock('@/db/queries', () => ({ fetchTemplateExercisesWithDetails: jest.fn(), fetchExercisesByIds: jest.fn() }));
jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));

import { buildSessionProgress } from '../useNextSessionProgress';

const ex = (exerciseId: string, targetRepMax: number | null = 12) => ({
  exerciseId,
  name: exerciseId,
  equipment: 'barbell',
  primaryMuscle: 'back',
  targetRepMin: 8,
  targetRepMax,
});
const set = (exerciseId: string, session: number, weight: number, reps: number, setNumber = 1) => ({
  exerciseId,
  sessionId: `s${session}`,
  setNumber,
  weight,
  reps,
  completedAt: new Date(session * 86_400_000),
  templateName: 'Upper',
});

describe('buildSessionProgress', () => {
  it('keeps the workout’s order and judges each lift against this workout’s targets', () => {
    const result = buildSessionProgress(
      [ex('row', 8), ex('curl')],
      [set('curl', 1, 52, 8), set('curl', 2, 58, 6), set('row', 1, 70, 8), set('row', 2, 70, 8)]
    );
    expect(result.map(r => r.exerciseId)).toEqual(['row', 'curl']);
    // 8 reps is the top of this workout's range for the row
    expect(result[0]).toMatchObject({ readyToIncrease: true, currentWeight: 70 });
    expect(result[1]).toMatchObject({ status: 'progressing', currentWeight: 58, previousWeight: 52 });
  });

  it('lists an exercise once even if the workout has it twice, and handles no history', () => {
    const result = buildSessionProgress([ex('row'), ex('row'), ex('new')], []);
    expect(result.map(r => [r.exerciseId, r.currentWeight])).toEqual([
      ['row', null],
      ['new', null],
    ]);
  });
});

describe('judging on the workout day', () => {
  const onDay = (exerciseId: string, session: number, name: string, weight: number, reps: number) => ({
    ...set(exerciseId, session, weight, reps),
    templateName: name,
  });

  it('judges the lift’s latest session on that workout, not a later one on another day', () => {
    const sets = [
      onDay('row', 1, 'Upper A', 60, 12),
      onDay('row', 2, 'Upper B', 50, 8),
    ];
    const [a] = buildSessionProgress([ex('row')], sets, 'upper a');
    expect(a).toMatchObject({ currentWeight: 60, readyToIncrease: true });
    const [b] = buildSessionProgress([ex('row')], sets, 'upper b');
    expect(b).toMatchObject({ currentWeight: 50, readyToIncrease: false });
  });

  it('falls back to the latest session when the lift hasn’t been done on that workout yet', () => {
    const [p] = buildSessionProgress([ex('row')], [onDay('row', 1, 'Upper A', 60, 10)], 'lower b');
    expect(p).toMatchObject({ currentWeight: 60 });
  });
});
