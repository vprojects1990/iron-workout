import { warmLoads, withWarmups } from '../warmups';
import { newGym } from '../equipment';
import { decodePreferences } from '../personalisation';

const gym = newGym('kg', 'Test');
test('50% and 80% are based on working weight including the bar', () => {
  expect(warmLoads(gym, 'bench', 'barbell', 'kg', 100, 'Olympic')).toEqual([50, 80]);
  expect(warmLoads(gym, 'bench', 'barbell', 'kg', 85, 'Olympic')).toEqual([45, 70]);
});
test('does not duplicate the bar or reach the working load', () => {
  expect(warmLoads(gym, 'bench', 'barbell', 'kg', 22.5, 'Olympic')).toEqual([20, null]);
  expect(warmLoads(gym, 'bench', 'barbell', 'kg', 20, 'Olympic')).toEqual([null, null]);
});
test('uses custom steps, machine stacks and display units', () => {
  const g = newGym('kg', 'A');
  g.rules.row = { stack: [20, 45, 62, 77, 100] };
  g.rules.press = { step: 5 };
  expect(warmLoads(g, 'row', 'machine', 'kg', 100, 'Olympic')).toEqual([45, 77]);
  expect(warmLoads(g, 'press', 'dumbbell', 'kg', 40, 'Olympic')).toEqual([20, 30]);
  expect(warmLoads(g, 'row', 'machine', 'lbs', 220.46, 'Olympic')).toEqual([99.21, 169.76]);
});
test('one, two and no warmups keep working ids and targets, and logged sets are protected', () => {
  const working = [{ id: 'a', setNumber: 1, weight: 100, reps: 7, completed: false, dbSynced: false }];
  const first = { weight: 50, reps: 8 };
  const one = withWarmups(working, [first], 'a');
  expect(one[0]).toMatchObject({ ...first, isWarmup: true, completed: false });
  const two = withWarmups(one, [first, { weight: 80, reps: 6 }], 'b');
  expect(two[2]).toEqual({ ...working[0], setNumber: 3 });
  expect(withWarmups(two, [], 'c')).toEqual(working);
  two[0]!.completed = true;
  expect(withWarmups(two, [], 'd')).toBe(two);
});
test('selection memory is opt-in', () => {
  expect(decodePreferences('{}')).toMatchObject({ showWarmups: true, rememberWarmups: false });
  expect(decodePreferences('{"showWarmups":false,"rememberWarmups":true}')).toMatchObject({
    showWarmups: false,
    rememberWarmups: true,
  });
});
test('machine rounds to nearest five with ties upward and an exact option', () => {
  const press = (weight: number, exact = false) => warmLoads(gym, 'press', 'machine', 'kg', weight, 'Smith', exact);
  expect(press(79)).toEqual([40, 65]);
  expect(press(79, true)).toEqual([39.5, 63.2]);
  expect(press(73)[0]).toBe(35);
  expect(press(77)[0]).toBe(40);
  expect(press(95)[0]).toBe(50);
});
test('explicit increments and paired plates override default rounding', () => {
  const g = newGym('kg', 'Custom');
  g.customSteps = ['machine'];
  expect(warmLoads(g,'press','machine','kg',85,'Olympic')).toEqual([42.5,67.5]);
  g.plates = [{weight:5,pairs:8}];
  expect(warmLoads(g,'press','plateLoaded','kg',79,'Olympic',false,15)).toEqual([35,65]);
});

test('the same exercise can use a pin stack or a plate-loaded machine', () => {
  const g = newGym('kg', 'Club');
  g.rules.press = { stack: [33, 42, 57, 72] };
  g.plates = [{ weight: 5, pairs: 8 }];
  expect(warmLoads(g, 'press', 'machine', 'kg', 79, 'Olympic')).toEqual([42, 57]);
  expect(warmLoads(g, 'press', 'plateLoaded', 'kg', 79, 'Olympic', false, 15)).toEqual([35, 65]);
});
