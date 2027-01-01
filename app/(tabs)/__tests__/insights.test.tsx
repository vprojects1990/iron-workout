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
  templates: [{ id: 't1', name: 'Monday - Upper', splitId: 's1', dayOfWeek: 0 }],
};

const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, navigate: mockNavigate }), useFocusEffect: jest.fn(), useLocalSearchParams: () => ({}) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('react-native-gifted-charts', () => ({ BarChart: () => null }));
let mockOverride: typeof mockData | null = null;
jest.mock('@/hooks/useInsights', () => ({
  useInsights: () => ({ data: mockOverride ?? mockData, loading: false, error: null, refetch: jest.fn() }),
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
    Button: ({ title, onPress }: { title: string; onPress: () => void }) => (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title} />
    ),
    SheetHeader: ({ title }: { title: string }) => <Text>{title}</Text>,
    SegmentedControl: ({ options, onValueChange, accessibilityPrefix = 'Range' }: any) =>
      options.map((o: any) => (
        <Pressable key={o.value} onPress={() => onValueChange(o.value)} accessibilityRole="button" accessibilityLabel={`${accessibilityPrefix} ${o.label}`} />
      )),
  };
});
jest.mock('@/components/ui/Chip', () => {
  const { Text } = require('react-native');
  return { Chip: ({ label }: { label: string }) => <Text>{label}</Text> };
});
jest.mock('@/utils/haptics', () => ({ haptics: { selection: jest.fn(), tap: jest.fn() } }));

const mockPrefs = new Map<string,string>();
jest.mock('expo-sqlite/kv-store',()=>({
  getItemSync:(key:string)=>mockPrefs.get(key),
  setItemSync:(key:string,value:string)=>mockPrefs.set(key,value)
}));

describe('Insights', () => {
  beforeEach(()=>mockPrefs.clear());

  it('keeps dashboards separate and restores the range, section and average after remount',()=>{
    const first=render(<InsightsScreen/>);
    expect(first.queryByText('Personal records')).toBeNull();
    fireEvent.press(first.getByLabelText('Range Volume'));
    fireEvent.press(first.getByLabelText('Range 4 weeks'));
    fireEvent.press(first.getByRole('button',{name:'Muscles'}));
    expect(first.getByText('Muscle volume')).toBeTruthy();
    expect(first.queryByText('Workout averages')).toBeNull();
    first.unmount();
    const next=render(<InsightsScreen/>);
    expect(next.getByText('Muscle volume')).toBeTruthy();
    expect(mockPrefs.get('insights.dashboard.range')).toBe('4w');
    fireEvent.press(next.getByRole('button',{name:'Overview'}));
    expect(next.getByLabelText(/^Volume per workout/)).toBeTruthy();
  });

  it('ignores an invalid stored section and hides incomplete period comparisons',()=>{
    mockPrefs.set('insights.dashboard.section','retired');
    mockOverride={...mockData,sessions:mockData.sessions.slice(0,2)};
    const ui=render(<InsightsScreen/>);
    expect(ui.getByText('Workout averages')).toBeTruthy();
    expect(ui.queryByText(/vs prior period/)).toBeNull();
  });
  afterEach(() => {
    mockOverride = null;
  });

  it('compares workout counts only when a prior window has history', () => {
    mockOverride = {
      ...mockData,
      sessions: [...mockData.sessions, { ...mockData.sessions[0]!, id: 'prior', completedAt: daysAgo(100) }],
    };
    const ui = render(<InsightsScreen />);
    expect(ui.getByText(/\+1 workout vs prior period/)).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Range All'));
    expect(ui.queryByText(/vs prior period/)).toBeNull();
  });

  it('with nothing logged, offers to start a workout', () => {
    mockOverride = { ...mockData, sessions: [], sets: [] };
    const utils = render(<InsightsScreen />);
    fireEvent.press(utils.getByRole('button', { name: 'Start a Workout' }));
    expect(mockNavigate).toHaveBeenCalledWith('/(tabs)/workout');
  });

  it('only offers workout pills for the configured split', () => {
    mockOverride = {
      ...mockData,
      sessions: [
        { id: 'a', templateName: 'Monday - Upper A', startedAt: daysAgo(6), completedAt: daysAgo(6), durationSeconds: 50 * 60 },
        { id: 'b', templateName: 'Tuesday - Lower A', startedAt: daysAgo(5), completedAt: daysAgo(5), durationSeconds: 50 * 60 },
        { id: 'c', templateName: 'Monday - Upper', startedAt: daysAgo(13), completedAt: daysAgo(13), durationSeconds: 50 * 60 },
      ],
      templates: [
        { id: 't1', name: 'Monday - Upper A', splitId: 's1', dayOfWeek: 0 },
        { id: 't2', name: 'Tuesday - Lower A', splitId: 's1', dayOfWeek: 1 },
      ],
    };
    const utils = render(<InsightsScreen />);
    fireEvent.press(utils.getByRole('button', { name: 'Strength' }));
    expect(utils.getByText('Upper A')).toBeTruthy();
    expect(utils.getAllByLabelText('Range 12 weeks')).toHaveLength(1);
    expect(utils.getByText('Lower A')).toBeTruthy();
    expect(utils.queryByText('Upper')).toBeNull();
  });

  it('leads each card with its number for the default 12 weeks', () => {
    const utils = render(<InsightsScreen />);
    expect(utils.getByLabelText(/^Workout time: average 53 minutes\./)).toBeTruthy();
    expect(utils.queryByLabelText('Workouts, 2')).toBeNull();
    expect(utils.queryByLabelText('Working sets, 2')).toBeNull();
    expect(utils.queryByLabelText('Avg time, 53 min')).toBeNull();
    expect(utils.getByText('53m')).toBeTruthy();
    expect(utils.getByRole('header', { name: 'Average workout time' })).toBeTruthy();
  });

  it('keeps lift volume and date filters independent from workout averages', () => {
    const utils = render(<InsightsScreen />);
    fireEvent.press(utils.getByRole('button', { name: 'Strength' }));
    fireEvent.press(utils.getByRole('button', { name: 'Lift metric Volume' }));
    fireEvent.press(utils.getByRole('button', { name: 'Lift range All' }));
    expect(utils.getByLabelText('Barbell Row, Volume, All')).toBeTruthy();
    expect(utils.getByText('+14.3%')).toBeTruthy();
    expect(utils.getByLabelText('Range 12 weeks')).toBeTruthy();
  });

  it('switches workout averages without changing the selected range', () => {
    const utils = render(<InsightsScreen />);
    fireEvent.press(utils.getByRole('button', { name: 'Range Volume' }));
    expect(utils.getByLabelText(/^Volume per workout:/)).toBeTruthy();
    expect(utils.queryByLabelText(/^Workout time:/)).toBeNull();
    fireEvent.press(utils.getByRole('button', { name: 'Range Rest' }));
    expect(utils.getByLabelText(/^Planned rest: average 2 minutes\./)).toBeTruthy();
    expect(utils.getByLabelText('Range 12 weeks')).toBeTruthy();
  });

  it('offers all history instead of empty charts for a quiet range', () => {
    mockOverride = { ...mockData, sessions: mockData.sessions.slice(2), sets: [] };
    const utils = render(<InsightsScreen />);
    expect(utils.queryByLabelText(/^Consistency:/)).toBeNull();
    fireEvent.press(utils.getByRole('button', { name: 'Show all history' }));
    expect(utils.getByLabelText(/^Workout time: average 90 minutes/)).toBeTruthy();
  });

  it('includes older workouts when the range is All', () => {
    const utils = render(<InsightsScreen />);
    fireEvent.press(utils.getByRole('button', { name: 'Range All' }));
    expect(utils.getByLabelText(/^Workout time: average 65 minutes\./)).toBeTruthy();
  });

  it('opens a body part’s lifts', () => {
    const utils = render(<InsightsScreen />);
    fireEvent.press(utils.getByRole('button', { name: 'Strength' }));
    expect(utils.getByText(/progressing/)).toBeTruthy();
    fireEvent.press(utils.getByRole('button', { name: /^Back: 1 progressing/ }));
    expect(utils.getByLabelText('Barbell Row, 70 kg for 8 reps, Progressing')).toBeTruthy();
  });

  // The Jest preset runs as iOS, where the push waits for the Modal's onDismiss
  it('opens a lift only after the body-part sheet has closed (iOS)', () => {
    mockPush.mockClear();
    const { Modal } = require('react-native');
    const utils = render(<InsightsScreen />);
    fireEvent.press(utils.getByRole('button', { name: 'Strength' }));
    fireEvent.press(utils.getByRole('button', { name: /^Back: 1 progressing/ }));
    fireEvent.press(utils.getByLabelText('Barbell Row, 70 kg for 8 reps, Progressing'));
    // Not while the sheet is still sliding away…
    expect(mockPush).not.toHaveBeenCalled();
    // …but as soon as it has gone
    utils.UNSAFE_getByType(Modal).props.onDismiss();
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise/[id]', params: { id: 'row' } });
  });

  it('closing the sheet without picking a lift opens nothing', () => {
    const { Modal } = require('react-native');
    mockPush.mockClear();
    const utils = render(<InsightsScreen />);
    fireEvent.press(utils.getByRole('button', { name: 'Strength' }));
    fireEvent.press(utils.getByRole('button', { name: /^Back: 1 progressing/ }));
    utils.UNSAFE_getByType(Modal).props.onRequestClose();
    utils.UNSAFE_getByType(Modal).props.onDismiss();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
