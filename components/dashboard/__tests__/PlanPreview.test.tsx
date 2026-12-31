import React from 'react';
import * as Native from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { PlanPreview, SessionRecap } from '../PlanPreview';
import { WeekStrip } from '../WeekStrip';
jest.mock('@/components/Themed', () => ({
  Text: require('react-native').Text,
  useColors: () => new Proxy({}, { get: () => '#101010' }),
}));
jest.mock('@/components/workout/UpperGuide', () => ({ UpperGuide: ({ children }: any) => children }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('@/hooks/useSettings', () => ({ convertWeight: (n: number) => n }));
jest.mock('@/hooks/useWorkoutHistory', () => ({
  useWorkoutDetails: () => ({
    details: [
      { exerciseId: 'a', name: 'Press', sets: [{ reps: 7 }, { reps: 8 }, { isWarmup: true, reps: 9 }] },
    ],
  }),
}));
jest.mock('@/db/queries', () => ({
  fetchTemplateExercisesWithDetails: () => [
    {
      id: 'a',
      exerciseId: 'custom-row',
      name: 'Back Row - Lat Focus',
      targetSets: null,
      equipment: 'plateLoaded',
    },
    { id: 'b', exerciseId: 'press', name: 'Press', targetSets: 3, equipment: 'machine' },
  ],
  fetchLastSessionSets: () => new Map([['custom-row', [{ isWarmup: true }, {}, {}]]]),
}));
jest.mock('@/db/exercisePreferences', () => ({
  loadExercisePreferencesSafe: () => new Map(),
  toExerciseSettings: () => ({}),
}));
jest.mock('@/hooks/useNextSessionProgress', () => ({
  useNextSessionProgress: () => ({
    loaded: true,
    progress: [
      { exerciseId: 'custom-row', currentWeight: 40 },
      { exerciseId: 'press', currentWeight: 60, readyToIncrease: true },
    ],
  }),
}));
jest.mock('@/utils/progression', () => ({ suggestNextWeight: () => ({ display: 65 }) }));
const plan = {
  id: 'test',
  name: 'Upper B',
  type: 'upper',
  dayOfWeek: 3,
  orderIndex: 0,
  lastPerformed: null,
  exerciseCount: 2,
};
it('counts planned work without warmups and discloses previous and suggested loads only on request', () => {
  const ui = render(<PlanPreview template={plan} unit="kg" />);
  expect(ui.getByText(/5 working sets/)).toBeTruthy();
  expect(ui.queryByText('Press')).toBeNull();
  fireEvent.press(ui.getByLabelText('Exercise preview'));
  expect(ui.getByText('Last 40 kg / side')).toBeTruthy();
  expect(ui.getByText('Target 65 kg')).toBeTruthy();
  fireEvent.press(ui.getByLabelText('Exercise preview'));
  expect(ui.queryByText('Press')).toBeNull();
});
it('lets scheduled days open previews and leaves rest days alone', () => {
  const onDay = jest.fn();
  const ui = render(<WeekStrip workoutCount={1} workoutDays={[0]} plannedDays={[0, 3]} onDay={onDay} />);
  fireEvent.press(ui.getByLabelText(/^Wednesday/));
  expect(onDay).not.toHaveBeenCalled();
  fireEvent.press(ui.getByLabelText(/^Thursday/));
  expect(onDay).toHaveBeenCalledWith(3);
  fireEvent.press(ui.getByLabelText(/^Monday/));
  expect(onDay).toHaveBeenCalledWith(0);
});
it('summarises completed work without counting warm-up reps', () => {
  const ui = render(<SessionRecap id="session" />);
  fireEvent.press(ui.getByText('View Workout Summary'));
  expect(ui.getByLabelText('Press, 2 sets · 15 reps')).toBeTruthy();
  expect(ui.getByText('2 sets · 15 reps')).toBeTruthy();
  fireEvent.press(ui.getByText('Hide summary'));
  expect(ui.queryByText('Press')).toBeNull();
});

it('aligns the set and rep counts under their own headings on larger screens', () => {
  const dimensions = jest
    .spyOn(Native.Dimensions, 'get')
    .mockReturnValue({ width: 440, height: 956, scale: 3, fontScale: 1 });
  try {
    const ui = render(<SessionRecap id="session" />);
    fireEvent.press(ui.getByText('View Workout Summary'));
    expect(ui.getByText('Sets', { includeHiddenElements: true })).toBeTruthy();
    expect(ui.getByText('Reps', { includeHiddenElements: true })).toBeTruthy();
    expect(ui.getByText('2')).toBeTruthy();
    expect(ui.getByText('15')).toBeTruthy();
  } finally {
    dimensions.mockRestore();
  }
});
