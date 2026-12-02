import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { TemplateRow } from '../workout';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: jest.fn() }));
jest.mock('@/hooks/useWorkoutTemplates', () => ({ useWorkoutSplits: jest.fn(), useWorkoutMutations: jest.fn() }));
jest.mock('@/hooks/useWorkoutDashboard', () => ({ useWorkoutDashboard: jest.fn() }));
jest.mock('@/contexts/ActiveWorkoutContext', () => ({ useActiveWorkoutContext: jest.fn() }));
jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/components/ui', () => ({ Button: () => null, SwipeableRow: ({ children }: any) => children }));
jest.mock('@/components/dashboard', () => ({ TodayCard: () => null, WeekStrip: () => null, deriveTodayState: jest.fn() }));
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn(), selection: jest.fn(), press: jest.fn() } }));
jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));

const template = { id: 'upper', name: 'Upper', dayOfWeek: 3, exerciseCount: 6, lastPerformed: null } as any;

beforeEach(() => jest.clearAllMocks());

describe('Workout tab TemplateRow', () => {
  it('shows a visible Edit button that opens the editor without starting the workout', () => {
    const utils = render(<TemplateRow template={template} isLast />);
    expect(utils.getByText('Edit')).toBeTruthy();
    fireEvent.press(utils.getByRole('button', { name: 'Edit Upper' }));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/workout/edit-template?templateId=upper');
  });

  it('still starts the workout when the row itself is tapped', () => {
    const utils = render(<TemplateRow template={template} isLast />);
    fireEvent.press(utils.getByRole('button', { name: 'Start Upper' }));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/workout/upper');
  });

  it('truncates a long name to one line and keeps Edit', () => {
    const long = { ...template, name: 'Upper Body Push Hypertrophy Block Week Three Deload' };
    const utils = render(<TemplateRow template={long} isLast />);
    expect(utils.getByText(long.name).props.numberOfLines).toBe(1);
    expect(utils.getByText('Edit')).toBeTruthy();
  });
});
