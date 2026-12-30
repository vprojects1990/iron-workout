import { changeGear, gearChoice, calculatePlates, newGym, validGym } from '../equipment';
import { applyPreferences, defaultPreferences, decodePreferences } from '../personalisation';
import { suggestNextWeight } from '../progression';

afterEach(() => applyPreferences(defaultPreferences));

test('profile switching, exercise overrides and stack limits survive settings decoding', () => {
  const gym = newGym('kg', 'A');
  gym.steps.machine = 5;
  gym.rules.press = { stack: [40, 47, 54, 61, 68, 75, 82] };
  gym.rules.row = { step: 1.25 };
  const gyms = [gym, newGym('kg', 'B')];
  const activate = (active: string) =>
    applyPreferences(decodePreferences(JSON.stringify({ equipment: { active, gyms } })));
  activate('A');
  expect(suggestNextWeight(68, 'machine', 'kg', 'press')?.display).toBe(75);
  expect(suggestNextWeight(82, 'machine', 'kg', 'press')).toBeNull();
  expect(suggestNextWeight(60, 'machine', 'kg', 'row')?.display).toBe(61.25);
  expect(suggestNextWeight(60, 'machine', 'kg')?.display).toBe(65);
  expect(suggestNextWeight(60, 'machine', 'lbs')?.display).toBe(143.3);
  expect(suggestNextWeight(60, 'bodyweight', 'kg')).toBeNull();
  activate('B');
  expect(suggestNextWeight(60, 'machine', 'kg')?.display).toBe(62.5);
});

test('rejects duplicate plate sizes and non-increasing stacks', () => {
  const gym = newGym('lbs', 'Gym');
  expect(validGym({ ...gym, plates: [...gym.plates, ...gym.plates] })).toBe(false);
  expect(validGym({ ...gym, rules: { press: { stack: [10, 5] } } })).toBe(false);
});
test('calculates exact and nearest totals including the bar', () => {
  const { plates } = newGym('kg', 'Gym');
  const totals = (target: number) => calculatePlates(20, plates, target).map(x => x.total);
  expect(totals(87.5)).toEqual([87.5]);
  expect(totals(86)).toEqual([85, 87.5]);
  expect(totals(10)).toEqual([20]);
  expect(calculatePlates(20, [], 40)).toEqual([{ total: 20, side: [] }]);
});
test('uses two smaller pairs when the biggest plate would prevent an exact match', () => {
  const plates = [{ weight: 4, pairs: 1 }, { weight: 3, pairs: 2 }];
  expect(calculatePlates(20, plates, 32)).toEqual([{ total: 32, side: [[3, 2]] }]);
});
test('equipment survives restart, stays local to a gym and changes progression', () => {
  const a = newGym('kg','A');
  a.steps.machine = 7;
  const data = changeGear({active:'A',gyms:[a,newGym('kg','B')]},'press','machine');
  const restored = decodePreferences(JSON.stringify({equipment:data}));
  applyPreferences(restored);
  expect(gearChoice(restored.equipment,'press')?.type).toBe('machine');
  expect(suggestNextWeight(79,'barbell','kg','press')?.display).toBe(86);
  expect(gearChoice({...data,active:'B'},'press')).toBeUndefined();
  expect(gearChoice(changeGear(data,'press',''),'press')).toBeUndefined();
  const standard = changeGear(undefined,'press','machine');
  expect(gearChoice(decodePreferences(JSON.stringify({equipment:standard})).equipment,'press')?.type).toBe('machine');
});

test('switching from pin to plate loading uses starting resistance and available pairs instead of the stack', () => {
  const gym = newGym('kg', 'Club');
  gym.rules.press = { stack: [35, 42, 49, 56] };
  gym.plates = [{ weight: 5, pairs: 4 }];
  const data = { active: gym.name, gyms: [gym] };
  applyPreferences({ ...defaultPreferences, equipment: changeGear(data, 'press', 'machine') });
  expect(suggestNextWeight(35, 'barbell', 'kg', 'press')?.display).toBe(42);
  applyPreferences({ ...defaultPreferences, equipment: changeGear(data, 'press', 'plateLoaded', 15) });
  expect(suggestNextWeight(35, 'barbell', 'kg', 'press')?.display).toBe(45);
  expect(suggestNextWeight(55, 'barbell', 'kg', 'press')).toBeNull();
});
