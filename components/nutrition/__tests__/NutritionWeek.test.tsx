import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { NutritionWeek } from '../NutritionWeek';

jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return { Text, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { selection: jest.fn(), tap: jest.fn() } }));

const props = {
  targets: { calories: 2000, protein: 150, carbs: 250, fat: 65 },
  selected: '2020-10-05',
  days: [0, 1, 2].map(i => ({
    date: `2020-10-0${5 + i}`, dayOfWeek: i + 1, mealCount: i === 2 ? 0 : 1,
    totalCalories: i === 0 ? 500 : 0, totalProtein: i === 0 ? 30 : 0, status: 'no-data' as const,
  })),
};

it('counts logged zeroes, excludes unlogged days and selects local dates', () => {
  const onSelect = jest.fn();
  const ui = render(<NutritionWeek {...props} onSelect={onSelect} />);
  expect(ui.getByText('250 kcal')).toBeTruthy();
  fireEvent.press(ui.getByText('Protein'));
  expect(ui.getByText('15 g')).toBeTruthy();
  fireEvent.press(ui.getByLabelText('Tue 6, 0 g'));
  expect(onSelect).toHaveBeenCalledWith(new Date(2020, 9, 6));
  expect(ui.getByLabelText('Wed 7, no meals')).toBeTruthy();
});

it('shows an empty week without implying a zero average', () => {
  const ui = render(<NutritionWeek {...props} days={props.days.slice(2)} onSelect={jest.fn()} />);
  expect(ui.getByText('No meals logged this week')).toBeTruthy();
});
