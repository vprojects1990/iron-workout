import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { TodayCard } from '../TodayCard';

jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return { Text, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { press: jest.fn(), tap: jest.fn(), warning: jest.fn() } }));
jest.mock('@/hooks/usePressScale', () => ({
  usePressScale: () => ({ animatedStyle: {}, handlePressIn: jest.fn(), handlePressOut: jest.fn() }),
}));

describe('TodayCard', () => {
  it('starts the suggested workout', () => {
    const onPress = jest.fn();
    const { getByText } = render(
      <TodayCard state={{ kind: 'start', name: 'Upper A', detail: 'Scheduled for today · 4 exercises', onPress }} />
    );
    expect(getByText('Upper A')).toBeTruthy();
    fireEvent.press(getByText('Start Workout'));
    expect(onPress).toHaveBeenCalled();
  });

  it('offers Resume for an in-progress workout', () => {
    const { getByText } = render(
      <TodayCard state={{ kind: 'resume', name: 'Lower A', detail: 'In progress', onPress: jest.fn() }} />
    );
    expect(getByText('Resume Workout')).toBeTruthy();
  });

  it('has no action once today is logged', () => {
    const { queryByText, getByText } = render(<TodayCard state={{ kind: 'done' }} />);
    expect(getByText('Today’s workout is logged')).toBeTruthy();
    expect(queryByText('Start Workout')).toBeNull();
  });

  it('routes to split setup when nothing exists yet', () => {
    const onPress = jest.fn();
    const { getByText } = render(<TodayCard state={{ kind: 'setup', onPress }} />);
    fireEvent.press(getByText('Create Split'));
    expect(onPress).toHaveBeenCalled();
  });
});
