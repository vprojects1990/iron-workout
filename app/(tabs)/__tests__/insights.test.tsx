import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import InsightsScreen from '../insights';

const mockPush = jest.fn();
const now = new Date();
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000);
const mockData = {
  sessions: [
    { id: 'a', templateName: 'Monday - Upper', startedAt: daysAgo(8), completedAt: daysAgo(8), durationSeconds: 50 * 60 },
    { id: 'b', templateName: 'Monday - Upper', startedAt: daysAgo(1), completedAt: daysAgo(1), durationSeconds: 56 * 60 },
    { id: 'old', templateName: 'Monday - Upper', startedAt: daysAgo(200), completedAt: daysAgo(200), durationSeconds: 90 * 60 },
  ],
  sets: [
    { sessionId: 'a', exerciseId: 'row', setNumber: 1, weight: 70, reps: 7, restSeconds: 120 },
    { sessionId: 'b', exerciseId: 'row', setNumber: 1, weight: 70, reps: 8, restSeconds: 120 },
  ],
  exercises: new Map([['row', { id: 'row', name: 'Barbell Row', primaryMuscle: 'back' }]]),
  templates: [{ dayOfWeek: 0 }],
};

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('react-native-gifted-charts', () => ({ BarChart: () => null }));
jest.mock('@/hooks/useInsights', () => ({
  useInsights: () => ({ data: mockData, loading: false, error: null, refetch: jest.fn() }),
}));
jest.mock('@/hooks/useProgressiveOverload', () => ({ useProgressiveOverload: () => ({ exerciseProgress: [], refetch: jest.fn() }) }));
jest.mock('@/hooks/useSettings', () => ({
  useSettings: () => ({ settings: { weightUnit: 'kg' }, refetch: jest.fn() }),
  convertWeight: (kg: number) => kg,
}));
jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/components/ui', () => {
  const { Pressable, Text } = require('react-native');
  return {
    Button: () => null,
    SheetHeader: ({ title }: { title: string }) => <Text>{title}</Text>,
    SegmentedControl: ({ options, onValueChange }: any) =>
      options.map((o: any) => (
        <Pressable key={o.value} onPress={() => onValueChange(o.value)} accessibilityRole="button" accessibilityLabel={`Range ${o.label}`} />
      )),
  };
});
jest.mock('@/components/ui/Chip', () => ({ Chip: () => null }));
jest.mock('@/utils/haptics', () => ({ haptics: { selection: jest.fn(), tap: jest.fn() } }));

describe('Insights', () => {
  it('leads each card with its number for the default 12 weeks', () => {
    const utils = render(<InsightsScreen />);
    expect(utils.getByLabelText(/^Workout time: average 53 minutes\./)).toBeTruthy();
    expect(utils.getByLabelText(/^Planned rest: average 2 minutes\./)).toBeTruthy();
    expect(utils.getByText('53m')).toBeTruthy();
    expect(utils.getByRole('header', { name: 'Average workout time' })).toBeTruthy();
  });

  it('includes older workouts when the range is All', () => {
    const utils = render(<InsightsScreen />);
    fireEvent.press(utils.getByRole('button', { name: 'Range All' }));
    expect(utils.getByLabelText(/^Workout time: average 65 minutes\./)).toBeTruthy();
  });

  it('opens a body part’s lifts', () => {
    const utils = render(<InsightsScreen />);
    expect(utils.getByText(/progressing/)).toBeTruthy();
    fireEvent.press(utils.getByRole('button', { name: /^Back: 1 progressing/ }));
    expect(utils.getByLabelText('Barbell Row, 70 kg for 8 reps, Progressing')).toBeTruthy();
  });
});
