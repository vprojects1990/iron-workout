import { parseRow, diffSessionSets, isEmptyDiff, weightText, type EditRow, type StoredSet } from '../sessionEdit';

const kg = (n: number) => n;
const lbsToKg = (n: number) => Math.round((n / 2.20462) * 1000) / 1000;
const kgToLbs = (n: number) => Math.round(n * 2.20462 * 10) / 10;

const row = (over: Partial<EditRow> = {}): EditRow => ({
  key: 'k',
  id: 's1',
  exerciseId: 'bench',
  weightText: '80',
  repsText: '8',
  initialWeightText: '80',
  originalWeightKg: 80,
  ...over,
});

describe('parseRow', () => {
  it('parses weight and reps', () => {
    expect(parseRow(row({ weightText: '82.5', repsText: '6' }), kg)).toEqual({ id: 's1', exerciseId: 'bench', weight: 82.5, reps: 6 });
    expect(parseRow(row({ weightText: '82,5' }), kg)).toMatchObject({ weight: 82.5 });
    expect(parseRow(row({ weightText: '8.' }), kg)).toMatchObject({ weight: 8 });
    expect(parseRow(row({ weightText: '.5' }), kg)).toMatchObject({ weight: 0.5 });
    expect(parseRow(row({ weightText: '1.2.3' }), kg)).toEqual({ error: 'Weight must be a number' });
  });

  it('treats an empty weight as bodyweight (0)', () => {
    expect(parseRow(row({ weightText: '', originalWeightKg: null }), kg)).toMatchObject({ weight: 0 });
  });

  it('rejects bad input', () => {
    expect(parseRow(row({ repsText: '' }), kg)).toEqual({ error: 'Reps must be a whole number' });
    expect(parseRow(row({ repsText: '8.5' }), kg)).toEqual({ error: 'Reps must be a whole number' });
    expect(parseRow(row({ repsText: '0' }), kg)).toMatchObject({ error: expect.stringMatching(/1–999/) });
    expect(parseRow(row({ weightText: 'abc' }), kg)).toEqual({ error: 'Weight must be a number' });
    expect(parseRow(row({ weightText: '-5' }), kg)).toEqual({ error: 'Weight must be a number' });
    expect(parseRow(row({ weightText: '1001' }), kg)).toEqual({ error: 'Weight is out of range' });
  });

  it('converts lbs to kg, but keeps an untouched weight exactly', () => {
    const stored = 36.287; // logged as 80 lb
    const shown = weightText(stored, kgToLbs);
    expect(parseRow(row({ weightText: shown, initialWeightText: shown, originalWeightKg: stored }), lbsToKg)).toMatchObject({
      weight: stored,
    });
    expect(parseRow(row({ weightText: '85', initialWeightText: shown, originalWeightKg: stored }), lbsToKg)).toMatchObject({
      weight: lbsToKg(85),
    });
  });
});

describe('diffSessionSets', () => {
  const original: StoredSet[] = [
    { id: 'a1', exerciseId: 'bench', setNumber: 1, weight: 80, reps: 8 },
    { id: 'a2', exerciseId: 'bench', setNumber: 2, weight: 80, reps: 8 },
    { id: 'b1', exerciseId: 'row', setNumber: 1, weight: 60, reps: 10 },
  ];
  const keep = original.map(s => ({ id: s.id, exerciseId: s.exerciseId, weight: s.weight, reps: s.reps }));

  it('is empty when nothing changed', () => {
    expect(isEmptyDiff(diffSessionSets(original, keep))).toBe(true);
  });

  it('updates a changed set only', () => {
    const edited = keep.map(s => (s.id === 'a2' ? { ...s, weight: 82.5 } : s));
    expect(diffSessionSets(original, edited)).toEqual({
      updates: [{ id: 'a2', setNumber: 2, weight: 82.5, reps: 8 }],
      deletes: [],
      inserts: [],
    });
  });

  it('deletes a removed set and renumbers the rest', () => {
    const edited = keep.filter(s => s.id !== 'a1');
    expect(diffSessionSets(original, edited)).toEqual({
      updates: [{ id: 'a2', setNumber: 1, weight: 80, reps: 8 }],
      deletes: ['a1'],
      inserts: [],
    });
  });

  it('inserts an added set after the existing ones', () => {
    const edited = [...keep.slice(0, 2), { id: null, exerciseId: 'bench', weight: 80, reps: 6 }, keep[2]];
    expect(diffSessionSets(original, edited)).toEqual({
      updates: [],
      deletes: [],
      inserts: [{ exerciseId: 'bench', setNumber: 3, weight: 80, reps: 6 }],
    });
  });
});
