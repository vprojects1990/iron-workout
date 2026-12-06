import { mergeRestoredExercises } from '../restoreExercises';

/** Last time's sets: n working sets, after w warm-ups. */
const sets = (n: number, w = 0) => [...Array.from({ length: w }, () => ({ isWarmup: true })), ...Array.from({ length: n }, () => ({}))];

const bench = { exerciseId: 'bench', name: 'Bench Press', equipment: 'barbell' };
const row = { exerciseId: 'row', name: 'Barbell Row', equipment: 'barbell' };
const curl = { exerciseId: 'curl', name: 'Curl', equipment: 'dumbbell' };

describe('mergeRestoredExercises', () => {
  it('restores every template exercise even with no logged sets', () => {
    const result = mergeRestoredExercises([bench, row], new Map([['bench', sets(3)], ['row', sets(3)]]), [], []);
    expect(result.map(e => e.name)).toEqual(['Bench Press', 'Barbell Row']);
    expect(result[0].sets).toHaveLength(3);
    expect(result[0].sets.every(s => !s.completed)).toBe(true);
  });

  it('fills logged sets and pads to last session count', () => {
    const result = mergeRestoredExercises(
      [bench],
      new Map([['bench', sets(3)]]),
      [{ id: 'l1', exerciseId: 'bench', setNumber: 1, reps: 8, weight: 80 }],
      []
    );
    expect(result[0].sets.map(s => s.completed)).toEqual([true, false, false]);
    expect(result[0].sets[0]).toMatchObject({ id: 'l1', reps: 8, weight: 80, dbSynced: true });
  });

  it('never drops logged sets beyond last session count', () => {
    const logged = [1, 2, 3, 4].map(n => ({ id: `l${n}`, exerciseId: 'bench', setNumber: n, reps: 8, weight: 80 }));
    const result = mergeRestoredExercises([bench], new Map([['bench', sets(3)]]), logged, []);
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
      new Map([['bench', sets(2)]]),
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
    expect(mergeRestoredExercises([benchTarget], new Map([['bench', sets(2)]]), [], [])[0].sets).toHaveLength(4);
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

  describe('warm-ups', () => {
    const benchTarget = { exerciseId: 'bench', name: 'Bench', equipment: 'barbell', targetSets: 3 };

    it('opens with last time’s warm-ups (marked) before the target working sets, as a new workout does', () => {
      const [card] = mergeRestoredExercises([benchTarget], new Map([['bench', sets(5, 2)]]), [], []);
      expect(card!.sets.map(s => !!s.isWarmup)).toEqual([true, true, false, false, false]);
    });

    it('keeps every working set after a restart with the warm-ups logged', () => {
      const logged = [
        { id: 'w1', exerciseId: 'bench', setNumber: 1, reps: 10, weight: 40, isWarmup: true },
        { id: 'w2', exerciseId: 'bench', setNumber: 2, reps: 5, weight: 60, isWarmup: true },
        { id: 's1', exerciseId: 'bench', setNumber: 3, reps: 8, weight: 80, rir: 2 },
      ];
      const [card] = mergeRestoredExercises([benchTarget], new Map([['bench', sets(3, 2)]]), logged, []);
      expect(card!.sets.map(s => [s.setNumber, !!s.isWarmup, s.completed])).toEqual([
        [1, true, true],
        [2, true, true],
        [3, false, true],
        [4, false, false],
        [5, false, false],
      ]);
      expect(card!.sets[2]!.rir).toBe(2);
    });

    it('counts working sets without the warm-ups when there is no target', () => {
      const noTarget = { ...benchTarget, targetSets: null };
      const [card] = mergeRestoredExercises([noTarget], new Map([['bench', sets(3, 2)]]), [], []);
      expect(card!.sets.map(s => !!s.isWarmup)).toEqual([true, true, false, false, false]);
    });
  });
});

