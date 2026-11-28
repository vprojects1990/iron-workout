import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { SetInput, resolveSetValues } from '../SetInput';

jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return {
    Text,
    useColors: () => new Proxy({}, { get: () => '#000000' }),
  };
});

jest.mock('@/utils/haptics', () => ({
  haptics: { warning: jest.fn(), tap: jest.fn(), success: jest.fn() },
}));

const pendingSet = { setNumber: 1, reps: null, weight: null, completed: false };

describe('resolveSetValues', () => {
  it('uses typed values over previous ones', () => {
    expect(resolveSetValues('85', '6', { weight: 80, reps: 8 })).toEqual({ weight: 85, reps: 6 });
  });

  it('falls back to previous values for empty fields', () => {
    expect(resolveSetValues('', '', { weight: 80, reps: 8 })).toEqual({ weight: 80, reps: 8 });
    expect(resolveSetValues('82.5', '', { weight: 80, reps: 8 })).toEqual({ weight: 82.5, reps: 8 });
  });

  it('accepts a comma decimal separator', () => {
    expect(resolveSetValues('82,5', '5', undefined)).toEqual({ weight: 82.5, reps: 5 });
  });

  it('rejects malformed or out-of-range input', () => {
    expect(resolveSetValues('Infinity', '5', undefined)).toEqual({ missing: ['weight'] });
    expect(resolveSetValues('12abc', '5', undefined)).toEqual({ missing: ['weight'] });
    expect(resolveSetValues('1.2.3', '5', undefined)).toEqual({ missing: ['weight'] });
    expect(resolveSetValues('5000', '5', undefined)).toEqual({ missing: ['weight'] });
    expect(resolveSetValues('80', '99999', undefined)).toEqual({ missing: ['reps'] });
    expect(resolveSetValues('80', '8.5', undefined)).toEqual({ missing: ['reps'] });
  });

  it('reports missing fields when there is nothing to fall back to', () => {
    expect(resolveSetValues('', '', undefined)).toEqual({ missing: ['weight', 'reps'] });
    expect(resolveSetValues('60', '0', undefined)).toEqual({ missing: ['reps'] });
  });
});

describe('SetInput', () => {
  it('shows last session values as placeholders', () => {
    const { getByPlaceholderText } = render(
      <SetInput set={pendingSet} weightUnit="kg" previousSet={{ weight: 80, reps: 8 }} onComplete={jest.fn()} />
    );
    expect(getByPlaceholderText('80')).toBeTruthy();
    expect(getByPlaceholderText('8')).toBeTruthy();
  });

  it('logs last session values with one tap', () => {
    const onComplete = jest.fn();
    const { getByTestId } = render(
      <SetInput set={pendingSet} weightUnit="kg" previousSet={{ weight: 80, reps: 8 }} onComplete={onComplete} />
    );
    fireEvent.press(getByTestId('log-set-1'));
    expect(onComplete).toHaveBeenCalledWith(8, 80);
  });

  it('shows previous weight in lbs when the unit is lbs', () => {
    const { getByPlaceholderText } = render(
      <SetInput set={pendingSet} weightUnit="lbs" previousSet={{ weight: 100, reps: 5 }} onComplete={jest.fn()} />
    );
    expect(getByPlaceholderText('220.5')).toBeTruthy();
  });

  it('does not log when there is no value and no previous set', () => {
    const onComplete = jest.fn();
    const { getByTestId } = render(<SetInput set={pendingSet} weightUnit="kg" onComplete={onComplete} />);
    fireEvent.press(getByTestId('log-set-1'));
    expect(onComplete).not.toHaveBeenCalled();
  });
});
