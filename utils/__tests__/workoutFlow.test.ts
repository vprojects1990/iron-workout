import { nextOpenSet, moveRow, remainingMinutes } from '../workoutFlow';
import { snapshotSession, parseSessionState } from '@/contexts/sessionState';
import type { WorkoutExercise } from '@/types/workout';

function card(id: string, completed = false): WorkoutExercise {
  return { id, name: id, exerciseId: id, equipment: 'barbell',
    settings: { restSecondsOverride: null, weightUnitOverride: null },
    sets: [{ id: id + '-1', completed, setNumber: 1, reps: null, weight: null, dbSynced: completed }] };
}

it('advances past completed cards and wraps to unfinished work', () => {
  const rows = [card('a'), card('b', true), card('c')];
  expect(nextOpenSet(rows, 'b')?.setId).toBe('c-1');
  expect(nextOpenSet([card('a'), card('b', true)], 'b')?.cardId).toBe('a');
  expect(nextOpenSet([card('a', true)])).toBeNull();
});
it('counts running rest, warm-ups and overrides but no rest after the final set', () => {
  const first = card('a');
  first.settings.restSecondsOverride = 30;
  first.sets[0]!.isWarmup = true;
  expect(remainingMinutes([first, card('b')], 180, 60)).toBe(4);
  first.sets[0]!.isWarmup = false;
  expect(remainingMinutes([first, card('b')], 180, 60)).toBe(3);
  expect(remainingMinutes([card('b')], 180, 0)).toBe(1);
  expect(remainingMinutes([card('b', true)], 180, 60)).toBe(0);
});
it('keeps row identity, leaves the template alone and saves session order', () => {
  const rows = [card('a'), card('b'), card('c')];
  const moved = moveRow(rows, 2, 0);
  expect(moved[0]).toBe(rows[2]);
  expect(moveRow(moved, 0, 2)).toEqual(rows);
  expect(moveRow(rows, 0, -1)).toBe(rows);
  const state = parseSessionState(JSON.stringify(snapshotSession(moved, null)));
  expect(state?.cards.map(row => row.id)).toEqual(['c', 'a', 'b']);
});
