import { alternatives } from '../substitutions';
import { decodeEquipment, newGym } from '../equipment';
import { originalLift, dropSwapsTo } from '../../contexts/exerciseReplace';

const bench = { id: 'bb', name: 'Bench Press', equipment: 'barbell', primaryMuscle: 'chest' };
const db = { ...bench, id: 'db', equipment: 'dumbbell', name: 'Dumbbell Bench Press' };
const fly = { ...db, id: 'fly', name: 'Dumbbell Fly' };
const incline = { ...db, id: 'incline', name: 'Incline Dumbbell Press' };
const press = { ...bench, id: 'press', equipment: 'machine', name: 'Chest Press Machine' };
const rows = [bench, fly, incline, press, db];

test('ranks the closest movement first and excludes the source', () => {
  expect(alternatives(bench, rows, []).map((l) => l.id)).toEqual(['db', 'press', 'incline', 'fly']);
});
test('respects inventory and the other exercises in the workout', () => {
  expect(alternatives(bench, rows, ['incline'], ['dumbbell']).map((l) => l.id)).toEqual(['db', 'fly']);
  expect(alternatives(bench, rows, [], ['bodyweight'])).toEqual([]);
});
test('unknown movements do not imply a close match', () => {
  const custom = { ...bench, name: 'Custom A' };
  expect(alternatives(custom, [{ ...db, name: 'Custom B' }], [])[0]?.match).toBe('Same muscle');
});
test('profiles saved before inventory support still work', () => {
  const gym = newGym('kg', 'Gym');
  expect(decodeEquipment({ active: 'Gym', gyms: [gym] })?.active).toBe('Gym');
  gym.available = ['machine'];
  expect(decodeEquipment({ active: 'Gym', gyms: [gym] })?.gyms[0]?.available).toEqual(['machine']);
});
test('promoting a temporary swap to the plan leaves other substitutions intact', () => {
  const swaps = { bb: 'db', curl: 'hammer' };
  expect(originalLift(swaps, 'db')).toBe('bb');
  expect(dropSwapsTo(swaps, 'db')).toEqual({ curl: 'hammer' });
});
