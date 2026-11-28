import { mergeRestoredExercises } from '../restoreExercises';

const bench = { exerciseId: 'bench', name: 'Bench Press', equipment: 'barbell' };
const row = { exerciseId: 'row', name: 'Barbell Row', equipment: 'barbell' };
const curl = { exerciseId: 'curl', name: 'Curl', equipment: 'dumbbell' };

describe('mergeRestoredExercises', () => {
  it('restores every template exercise even with no logged sets', () => {
    const result = mergeRestoredExercises([bench, row], new Map([['bench', 3], ['row', 3]]), [], []);
    expect(result.map(e => e.name)).toEqual(['Bench Press', 'Barbell Row']);
    expect(result[0].sets).toHaveLength(3);
    expect(result[0].sets.every(s => !s.completed)).toBe(true);
  });

  it('fills logged sets and pads to last session count', () => {
    const result = mergeRestoredExercises(
      [bench],
      new Map([['bench', 3]]),
      [{ id: 'l1', exerciseId: 'bench', setNumber: 1, reps: 8, weight: 80 }],
      []
    );
    expect(result[0].sets.map(s => s.completed)).toEqual([true, false, false]);
    expect(result[0].sets[0]).toMatchObject({ id: 'l1', reps: 8, weight: 80, dbSynced: true });
  });

  it('never drops logged sets beyond last session count', () => {
    const logged = [1, 2, 3, 4].map(n => ({ id: `l${n}`, exerciseId: 'bench', setNumber: n, reps: 8, weight: 80 }));
    const result = mergeRestoredExercises([bench], new Map([['bench', 3]]), logged, []);
    expect(result[0].sets).toHaveLength(4);
  });

  it('keeps exercises added mid-workout, after the template ones', () => {
    const result = mergeRestoredExercises(
      [bench],
      new Map(),
      [{ id: 'c1', exerciseId: 'curl', setNumber: 1, reps: 12, weight: 14 }],
      [curl]
    );
    expect(result.map(e => e.name)).toEqual(['Bench Press', 'Curl']);
    expect(result[1].sets.map(s => s.completed)).toEqual([true, false]);
  });

  it('gives logged sets to the first card when a template repeats an exercise', () => {
    const result = mergeRestoredExercises(
      [bench, bench],
      new Map([['bench', 2]]),
      [{ id: 'l1', exerciseId: 'bench', setNumber: 1, reps: 8, weight: 80 }],
      []
    );
    expect(result[0].sets[0].completed).toBe(true);
    expect(result[1].sets.every(s => !s.completed)).toBe(true);
    expect(new Set(result.map(e => e.id)).size).toBe(2);
  });

  it('restores an empty workout from logged sets only', () => {
    const result = mergeRestoredExercises([], new Map(), [{ id: 'c1', exerciseId: 'curl', setNumber: 1, reps: 12, weight: 14 }], [curl]);
    expect(result).toHaveLength(1);
  });

  it('pads to the template target sets when there is one, and never drops logged sets', () => {
    const benchTarget = { ...bench, targetSets: 4 };
    expect(mergeRestoredExercises([benchTarget], new Map([['bench', 2]]), [], [])[0].sets).toHaveLength(4);
    const logged = [1, 2, 3, 4, 5].map(n => ({ id: `l${n}`, exerciseId: 'bench', setNumber: n, reps: 8, weight: 80 }));
    expect(mergeRestoredExercises([benchTarget], new Map(), logged, [])[0].sets).toHaveLength(5);
  });

  it('gives every exercise its remembered settings', () => {
    const result = mergeRestoredExercises(
      [bench],
      new Map(),
      [{ id: 'c1', exerciseId: 'curl', setNumber: 1, reps: 10, weight: 12 }],
      [curl],
      id => (id === 'bench' ? { restSecondsOverride: 120, weightUnitOverride: 'lbs' } : { restSecondsOverride: null, weightUnitOverride: null })
    );
    expect(result[0].settings).toEqual({ restSecondsOverride: 120, weightUnitOverride: 'lbs' });
    expect(result[1].settings).toEqual({ restSecondsOverride: null, weightUnitOverride: null });
  });
});
