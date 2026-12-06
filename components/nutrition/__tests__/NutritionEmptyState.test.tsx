import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { NutritionEmptyState } from '../NutritionEmptyState';

jest.mock('@/hooks/usePressScale', () => ({
  usePressScale: () => ({ animatedStyle: {}, handlePressIn: jest.fn(), handlePressOut: jest.fn() }),
}));
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn(), press: jest.fn() } }));
jest.mock('@/components/Themed', () => ({
  useColors: () => ({
    text: '#000',
    textSecondary: '#666',
    textTertiary: '#999',
    accent: '#E94560',
    systemGray: '#8E8E93',
  }),
}));

describe('NutritionEmptyState', () => {
  it('renders empty state message', () => {
    const { getByText } = render(<NutritionEmptyState />);
    expect(getByText('No meals logged')).toBeTruthy();
  });

  it('offers logging a meal when the day can take one', () => {
    const onAdd = jest.fn();
    const { getByText } = render(<NutritionEmptyState onAdd={onAdd} />);
    fireEvent.press(getByText('Log a Meal'));
    expect(onAdd).toHaveBeenCalled();
  });

  it('has no button for a day that can’t take meals', () => {
    expect(render(<NutritionEmptyState />).queryByText('Log a Meal')).toBeNull();
  });
});
