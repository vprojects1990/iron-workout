import React from 'react';
import { render } from '@testing-library/react-native';
import { DailyNutrition } from '../DailyNutrition';

jest.mock('@/components/Themed', () => ({
  useColors: () => ({
    tint: '#E94560',
    macroProteinText: '#007AFF',
    macroCarbsText: '#FF9500',
    macroFat: '#0A7C8C',
    text: '#000',
    textSecondary: '#666',
    textTertiary: '#999',
    fillSecondary: '#F2F2F7',
  }),
}));

describe('DailyNutrition', () => {
  const defaultProps = {
    totals: { calories: 1500, protein: 100, carbs: 150, fat: 50 },
    targets: { calories: 2000, protein: 150, carbs: 250, fat: 65 },
  };

  it('renders 4 macro labels', () => {
    const { getByText } = render(<DailyNutrition {...defaultProps} />);
    expect(getByText('Calories')).toBeTruthy();
    expect(getByText('Protein')).toBeTruthy();
    expect(getByText('Carbs')).toBeTruthy();
    expect(getByText('Fat')).toBeTruthy();
  });

  it('shows the calorie balance and distinguishes exceeding the goal', () => {
    const ui = render(<DailyNutrition {...defaultProps} />);
    expect(ui.getByText('500 kcal left')).toBeTruthy();
    ui.rerender(<DailyNutrition {...defaultProps} totals={{ ...defaultProps.totals, calories: 2050 }} />);
    expect(ui.getByText('50 kcal over')).toBeTruthy();
    expect(ui.getByLabelText(/Protein, 100 g, target 150, 50 g left/)).toBeTruthy();
  });

  it('handles zero targets without crashing', () => {
    const zeroTargets = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    const { getByText } = render(
      <DailyNutrition totals={defaultProps.totals} targets={zeroTargets} />
    );
    expect(getByText('Calories')).toBeTruthy();
  });
});
