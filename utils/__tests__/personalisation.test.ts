import * as native from 'expo-haptics';
import * as feedback from '../feedback';
import { applyPreferences, decodePreferences, defaultPreferences, macroBalance, restDuration } from '../personalisation';

afterEach(() => {
  applyPreferences(defaultPreferences);
  jest.clearAllMocks();
});

it('preserves prior behaviour for missing and invalid settings', () => {
  expect(decodePreferences(null)).toEqual(defaultPreferences);
  expect(decodePreferences('bad')).toEqual(defaultPreferences);
  expect(decodePreferences('{"autoRest":0,"currentKg":-2}')).toEqual(defaultPreferences);
});

it('keeps valid preferences and signed weekly goals', () => {
  const saved = { ...defaultPreferences, timerSound: false, currentKg: 80, goalKg: 75, weeklyKg: -0.5 };
  expect(decodePreferences(JSON.stringify(saved))).toEqual(saved);
});

it('keeps the timer alert independent of general haptics', () => {
  applyPreferences({ ...defaultPreferences, haptics: false });
  void feedback.selectionAsync();
  void feedback.impactAsync();
  void feedback.notificationAsync();
  expect(native.selectionAsync).not.toHaveBeenCalled();
  expect(native.impactAsync).not.toHaveBeenCalled();
  expect(native.notificationAsync).not.toHaveBeenCalled();
  void feedback.timerAlert();
  expect(native.notificationAsync).toHaveBeenCalledTimes(1);
  applyPreferences({ ...defaultPreferences, timerVibration: false });
  void feedback.timerAlert();
  expect(native.notificationAsync).toHaveBeenCalledTimes(1);
});

it('validates whole seconds including both bounds', () => {
  expect(['1', '75', '600', '601', '0', '', '1.5', '-6'].map(restDuration)).toEqual([1, 75, 600, null, null, null, null, null]);
});

it('allocates percentages by calories and reports a surplus or shortfall', () => {
  const macros = { calories: 2000, protein: 150, carbs: 250, fat: 65 };
  const balance = macroBalance(macros);
  expect(balance.total).toBe(2185);
  expect(balance.remaining).toBe(-185);
  expect(balance.percentages.reduce((a,b) => a+b)).toBe(100);
  expect(macroBalance({ ...macros, calories: 2300 }).remaining).toBe(115);
  expect(macroBalance({ calories: 0, protein: 0, carbs: 0, fat: 0 }).percentages).toEqual([0,0,0]);
});
