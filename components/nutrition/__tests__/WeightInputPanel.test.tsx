import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { WeightInputPanel } from '../WeightInputPanel';

jest.mock('@/components/Themed', () => ({
  useColors: () => new Proxy({}, { get: () => '#000000' }),
}));
jest.mock('@/utils/haptics', () => ({ haptics: { selection: jest.fn(), success: jest.fn() } }));

it('scales all four presets and lets custom grams override a preset', () => {
  const food = { fdcId: 1, description: 'Oats', caloriesPer100g: 380, proteinPer100g: 13, carbsPer100g: 68, fatPer100g: 7 };
  const onUse = jest.fn();
  const ui = render(<WeightInputPanel food={food} onUse={onUse} onBack={jest.fn()} />);
  for (const grams of [50, 100, 150, 200]) {
    fireEvent.press(ui.getByLabelText(`${grams} grams`));
    expect(ui.getByText(`${380 * grams / 100} kcal`)).toBeTruthy();
    expect(ui.getByLabelText(`${grams} grams`).props.accessibilityState.selected).toBe(true);
  }
  fireEvent.changeText(ui.getByLabelText('Weight in grams'), '125');
  expect(ui.getByLabelText('200 grams').props.accessibilityState.selected).toBe(false);
  fireEvent.press(ui.getByText('Use this food'));
  expect(onUse).toHaveBeenCalledWith({ name: 'Oats', calories: 475, protein: 16.3, carbs: 85, fat: 8.8 });
});
