import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { RestTimer, formatRest } from '../RestTimer';

jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return { Text, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn() } }));

describe('formatRest', () => {
  it('formats minutes and seconds', () => {
    expect(formatRest(90)).toBe('1:30');
    expect(formatRest(5)).toBe('0:05');
    expect(formatRest(0)).toBe('0:00');
  });
});

describe('RestTimer', () => {
  it('shows the countdown and names the set it follows', () => {
    const { getByText, getByLabelText } = render(
      <RestTimer seconds={90} afterSetNumber={2} onAdjust={jest.fn()} onSkip={jest.fn()} />
    );
    expect(getByText('1:30')).toBeTruthy();
    expect(getByLabelText('Rest after set 2, 90 seconds left')).toBeTruthy();
  });

  it('adjusts and skips', () => {
    const onAdjust = jest.fn();
    const onSkip = jest.fn();
    const { getByLabelText } = render(<RestTimer seconds={60} afterSetNumber={1} onAdjust={onAdjust} onSkip={onSkip} />);
    fireEvent.press(getByLabelText('Remove 15 seconds'));
    fireEvent.press(getByLabelText('Add 15 seconds'));
    fireEvent.press(getByLabelText('Skip rest'));
    expect(onAdjust.mock.calls).toEqual([[-15], [15]]);
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});
