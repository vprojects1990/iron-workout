import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { TodayCard } from '../TodayCard';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));

jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return { Text, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { press: jest.fn(), tap: jest.fn(), warning: jest.fn() } }));
jest.mock('@/hooks/usePressScale', () => ({
  usePressScale: () => ({ animatedStyle: {}, handlePressIn: jest.fn(), handlePressOut: jest.fn() }),
}));

describe('TodayCard', () => {
  it('offers early training without implying a workout is due on a rest day', () => {
    const onPress = jest.fn();
    const view = render(
      <TodayCard
        state={{
          kind: 'start',
          name: 'Upper',
          detail: '4 exercises',
          context: 'Rest day',
          restUntil: 'tomorrow',
          onPress,
        }}
      />,
    );
    expect(view.getByText('Rest day · Next workout tomorrow')).toBeTruthy();
    fireEvent.press(view.getByText('Start Workout Early'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('starts the suggested workout', () => {
    const onPress = jest.fn();
    const { getByText } = render(
      <TodayCard
        state={{ kind: 'start', name: 'Upper A', detail: 'Scheduled for today · 4 exercises', onPress }}
      />,
    );
    expect(getByText('Upper A')).toBeTruthy();
    fireEvent.press(getByText('Start Workout'));
    expect(onPress).toHaveBeenCalled();
  });

  it('offers Resume for an in-progress workout', () => {
    const { getByText } = render(
      <TodayCard state={{ kind: 'resume', name: 'Lower A', detail: 'In progress', onPress: jest.fn() }} />,
    );
    expect(getByText('Resume Workout')).toBeTruthy();
  });

  it('has no action once today is logged', () => {
    const { queryByText, getByText } = render(<TodayCard state={{ kind: 'done', next: null }} />);
    expect(getByText('Today’s workout is logged')).toBeTruthy();
    expect(getByText('Your next workout will show here on its day.')).toBeTruthy();
    expect(queryByText('Start Workout')).toBeNull();
  });

  it('shows the next workout and rest day once today is logged', () => {
    const next = { next: 'Next: Upper, Thursday', rest: 'Wednesday is a rest day. Take it easy.' };
    const { getByText, queryByText } = render(<TodayCard state={{ kind: 'done', next }} />);
    expect(getByText('Next: Upper, Thursday')).toBeTruthy();
    expect(getByText('Wednesday is a rest day. Take it easy.')).toBeTruthy();
    expect(queryByText('Your next workout will show here on its day.')).toBeNull();
  });

  it('shows only the next line when there is no rest day', () => {
    const { getByText, queryByText } = render(
      <TodayCard state={{ kind: 'done', next: { next: 'Next: Lower, tomorrow', rest: null } }} />,
    );
    expect(getByText('Next: Lower, tomorrow')).toBeTruthy();
    expect(queryByText(/rest day/)).toBeNull();
  });

  it('routes to split setup when nothing exists yet', () => {
    const onPress = jest.fn();
    const { getByText } = render(<TodayCard state={{ kind: 'setup', onPress }} />);
    fireEvent.press(getByText('Create Split'));
    expect(onPress).toHaveBeenCalled();
  });

  it('shows working set progress and the next lift without recommendations', () => {
    const ui = render(
      <TodayCard
        state={{
          kind: 'resume',
          name: 'Upper',
          detail: '3 of 12 working sets completed',
          completion: 0.25,
          current: 'Bench Press',
          onPress: jest.fn(),
        }}
      />,
    );
    expect(ui.getByRole('progressbar').props.accessibilityValue.now).toBe(25);
    expect(ui.getByText('Bench Press')).toBeTruthy();
    expect(ui.queryByText('Lifts to push')).toBeNull();
  });
});
