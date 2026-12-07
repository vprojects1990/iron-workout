import { pickHint, hasSeenHint, withHint } from '../workoutHints';

let n = 0;
const ex = (...completed: boolean[]) => ({ id: `card-${++n}`, sets: completed.map(c => ({ completed: c, dbSynced: c })) });

describe('pickHint', () => {
  it('teaches warm-ups before anything is logged', () => {
    const a = ex(false, false);
    expect(pickHint('', [a])).toEqual({ id: 'warmup', exerciseInstanceId: a.id });
  });

  it('teaches correcting a set once one is logged, on the card that has it', () => {
    const untouched = ex(false, false);
    const logged = ex(true, false);
    expect(pickHint('', [untouched, logged])).toEqual({ id: 'edit-set', exerciseInstanceId: logged.id });
  });

  it('waits for a logged set to finish saving before teaching how to correct it', () => {
    const saving = { id: 'saving', sets: [{ completed: true, dbSynced: false }, { completed: false }] };
    expect(pickHint('', [saving])?.id).toBe('warmup');
  });

  it('moves on to the next tip once one is seen, and stops when all are', () => {
    const a = ex(true, false);
    expect(pickHint('edit-set', [a])?.id).toBe('warmup');
    expect(pickHint('edit-set,warmup', [a])?.id).toBe('swipe-delete');
    expect(pickHint('edit-set,warmup,swipe-delete', [a])).toBeNull();
  });

  it('only teaches swipe-to-delete on a card with a set to spare', () => {
    const single = ex(true);
    const double = ex(true, true);
    expect(pickHint('edit-set,warmup', [single])).toBeNull();
    expect(pickHint('edit-set,warmup', [single, double])).toEqual({ id: 'swipe-delete', exerciseInstanceId: double.id });
  });

  it('prefers the card you are on over a finished one', () => {
    const done = ex(true, true);
    const current = ex(true, false);
    const settled = (e: { id: string }) => e.id === done.id;
    expect(pickHint('', [done, current], settled)).toEqual({ id: 'edit-set', exerciseInstanceId: current.id });
  });

  it('shows nothing in an empty workout', () => {
    expect(pickHint('', [])).toBeNull();
  });
});

describe('hasSeenHint and withHint', () => {
  it('match whole ids only', () => {
    expect(hasSeenHint('edit-set,warmup', 'warmup')).toBe(true);
    expect(hasSeenHint('', 'warmup')).toBe(false);
    expect(hasSeenHint('warmups', 'warmup')).toBe(false);
  });

  it('adds an id once', () => {
    expect(withHint('', 'warmup')).toBe('warmup');
    expect(withHint('warmup', 'edit-set')).toBe('warmup,edit-set');
    expect(withHint('warmup,edit-set', 'warmup')).toBe('warmup,edit-set');
  });
});
