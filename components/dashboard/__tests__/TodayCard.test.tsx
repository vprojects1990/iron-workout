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
    const view = render(<TodayCard state={{
      kind: 'start', name: 'Upper', detail: '4 exercises', context: 'Rest day', restUntil: 'tomorrow', onPress,
    }} />);
    expect(view.getByText('Rest day · Next workout tomorrow')).toBeTruthy();
    fireEvent.press(view.getByText('Start Workout Early'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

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
    const { getByText, queryByText } = render(<TodayCard state={{ kind: 'done', next: { next: 'Next: Lower, tomorrow', rest: null } }} />);
    expect(getByText('Next: Lower, tomorrow')).toBeTruthy();
    expect(queryByText(/rest day/)).toBeNull();
  });

  it('routes to split setup when nothing exists yet', () => {
    const onPress = jest.fn();
    const { getByText } = render(<TodayCard state={{ kind: 'setup', onPress }} />);
    fireEvent.press(getByText('Create Split'));
    expect(onPress).toHaveBeenCalled();
  });

  describe('lifts to push', () => {
    const rows = [
      { exerciseId: 'row', name: 'Barbell Row', kind: 'stalled' as const, label: 'Stalled', detail: '70 × 8 · 3 sessions at 70 kg', spoken: '70 kg for 8 reps, 3 sessions at 70 kg', tone: 'attention' as const },
    ];
    const start = { kind: 'start' as const, name: 'Upper A', detail: 'Today · 6 exercises', onPress: jest.fn() };

    beforeEach(() => mockPush.mockClear());

    it('sit between the session and its Start button, and open a lift’s history', () => {
      const utils = render(<TodayCard state={start} lifts={{ rows, onSeeInsights: jest.fn() }} />);
      expect(utils.getByRole('header', { name: 'Lifts to push' })).toBeTruthy();
      expect(utils.getByText('70 × 8 · 3 sessions at 70 kg')).toBeTruthy();
      expect(utils.getByText('Start Workout')).toBeTruthy();
      // VoiceOver hears words, not "×" and "·"
      fireEvent.press(utils.getByRole('button', { name: 'Barbell Row, Stalled. 70 kg for 8 reps, 3 sessions at 70 kg' }));
      expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise/[id]', params: { id: 'row' } });
    });

    it('link to Insights', () => {
      const onSeeInsights = jest.fn();
      const utils = render(<TodayCard state={start} lifts={{ rows, onSeeInsights }} />);
      fireEvent.press(utils.getByRole('button', { name: 'See Insights' }));
      expect(onSeeInsights).toHaveBeenCalled();
    });

    it('show under the next workout once today is logged', () => {
      const next = { next: 'Next: Upper B, Thursday', rest: null };
      const utils = render(<TodayCard state={{ kind: 'done', next }} lifts={{ rows, onSeeInsights: jest.fn() }} />);
      expect(utils.getByText('Next: Upper B, Thursday')).toBeTruthy();
      expect(utils.getByTestId('today-lifts')).toBeTruthy();
    });

    it('are left out with no rows, and never shown on the setup card', () => {
      expect(render(<TodayCard state={start} lifts={{ rows: [], onSeeInsights: jest.fn() }} />).queryByTestId('today-lifts')).toBeNull();
      expect(render(<TodayCard state={start} lifts={null} />).queryByTestId('today-lifts')).toBeNull();
      const setup = render(<TodayCard state={{ kind: 'setup', onPress: jest.fn() }} lifts={{ rows, onSeeInsights: jest.fn() }} />);
      expect(setup.queryByTestId('today-lifts')).toBeNull();
    });
  });
});
