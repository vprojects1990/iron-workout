import { resolveRestAnchor, adjustAnchorAfterSetDelete, anchorAfterUndo } from '../restAnchor';

const exercises = [
  {
    id: 'bench-1',
    sets: [
      { id: 'set-1000-1-a', setNumber: 1, completed: true },
      { id: 'set-3000-2-b', setNumber: 2, completed: true },
      { id: 'pending-x', setNumber: 3, completed: false },
    ],
  },
  {
    id: 'row-1',
    sets: [
      { id: 'set-2000-1-c', setNumber: 1, completed: true },
      { id: 'pending-y', setNumber: 2, completed: false },
    ],
  },
];

describe('resolveRestAnchor', () => {
  it('keeps the remembered set while it is completed and on screen', () => {
    expect(resolveRestAnchor(exercises, { exerciseInstanceId: 'row-1', setNumber: 1 })).toEqual({
      exerciseInstanceId: 'row-1',
      setNumber: 1,
    });
  });

  it('falls back to the most recently completed set', () => {
    expect(resolveRestAnchor(exercises, null)).toEqual({ exerciseInstanceId: 'bench-1', setNumber: 2 });
    // remembered exercise was removed
    expect(resolveRestAnchor(exercises, { exerciseInstanceId: 'gone', setNumber: 1 })).toEqual({
      exerciseInstanceId: 'bench-1',
      setNumber: 2,
    });
    // remembered set isn't completed
    expect(resolveRestAnchor(exercises, { exerciseInstanceId: 'bench-1', setNumber: 3 })).toEqual({
      exerciseInstanceId: 'bench-1',
      setNumber: 2,
    });
  });

  it('copes with set ids that have no timestamp (first one wins)', () => {
    const odd = [{ id: 'x', sets: [{ id: 'legacy-a', setNumber: 1, completed: true }, { id: 'legacy-b', setNumber: 2, completed: true }] }];
    expect(resolveRestAnchor(odd, null)).toEqual({ exerciseInstanceId: 'x', setNumber: 1 });
  });

  it('is null when nothing is completed', () => {
    expect(resolveRestAnchor([{ id: 'a', sets: [{ id: 'pending', setNumber: 1, completed: false }] }], null)).toBeNull();
  });
});

describe('adjustAnchorAfterSetDelete', () => {
  const anchor = { exerciseInstanceId: 'bench-1', setNumber: 3 };

  it('ends the rest when its own set is deleted', () => {
    expect(adjustAnchorAfterSetDelete(anchor, 'bench-1', 3)).toBeNull();
  });

  it('moves up one when an earlier set of the same exercise is deleted', () => {
    expect(adjustAnchorAfterSetDelete(anchor, 'bench-1', 1)).toEqual({ exerciseInstanceId: 'bench-1', setNumber: 2 });
  });

  it('is unchanged by a later set or another exercise', () => {
    expect(adjustAnchorAfterSetDelete(anchor, 'bench-1', 4)).toBe(anchor);
    expect(adjustAnchorAfterSetDelete(anchor, 'row-1', 1)).toBe(anchor);
    expect(adjustAnchorAfterSetDelete(null, 'bench-1', 1)).toBeNull();
  });
});

describe('anchorAfterUndo', () => {
  const saved = { exerciseInstanceId: 'a', setNumber: 3 };
  const moved = { exerciseInstanceId: 'a', setNumber: 2 };

  it('puts the timer back under its set when nothing has moved it since', () => {
    expect(anchorAfterUndo(moved, moved, saved)).toBe(saved);
  });

  it('goes back to the fallback (null) when that is where it was', () => {
    const fallbackMoved = { exerciseInstanceId: 'a', setNumber: 1 };
    expect(anchorAfterUndo(fallbackMoved, fallbackMoved, null)).toBeNull();
  });

  it('leaves a newer rest alone (a set logged after the delete)', () => {
    const newer = { exerciseInstanceId: 'b', setNumber: 1 };
    expect(anchorAfterUndo(newer, moved, saved)).toBe(newer);
  });
});
