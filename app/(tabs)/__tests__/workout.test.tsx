import { Alert } from 'react-native';
jest.mock('expo-sqlite/kv-store', () => ({ getItemSync: () => null }));
jest.mock('@/components/dashboard/PlanPreview', () => ({}));
import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { TemplateRow, TemplateGroup } from '../workout';

const mockPush = jest.fn();

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: jest.fn() }));
jest.mock('@/hooks/useWorkoutTemplates', () => ({
  useWorkoutSplits: jest.fn(),
  useWorkoutMutations: jest.fn(),
}));
jest.mock('@/hooks/useWorkoutDashboard', () => ({ useWorkoutDashboard: jest.fn() }));
jest.mock('@/contexts/ActiveWorkoutContext', () => ({ useActiveWorkoutContext: jest.fn() }));
jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/components/ui', () => ({ Button: () => null, SwipeableRow: ({ children }: any) => children }));
jest.mock('@/components/dashboard', () => ({
  TodayCard: () => null,
  WeekStrip: () => null,
  EmptyWorkoutRow: () => null,
  deriveTodayState: jest.fn(),
  liftsMatchHero: jest.fn(),
}));
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn(), selection: jest.fn(), press: jest.fn() } }));
jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));

const template = { id: 'upper', name: 'Upper', dayOfWeek: 3, exerciseCount: 6, lastPerformed: null } as any;

beforeEach(() => jest.clearAllMocks());

describe('Workout tab TemplateRow', () => {
  it('starts the workout when tapped, and has no Edit button of its own', () => {
    const utils = render(<TemplateRow template={template} isLast />);
    expect(utils.queryByText('Edit')).toBeNull();
    fireEvent.press(utils.getByRole('button', { name: 'Start Upper' }));
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/workout/upper');
  });

  it('truncates a long name to one line', () => {
    const long = { ...template, name: 'Upper Body Push Hypertrophy Block Week Three Deload' };
    const utils = render(<TemplateRow template={long} isLast />);
    expect(utils.getByText(long.name).props.numberOfLines).toBe(1);
  });
});

describe('split navigation', () => {
  const preview = jest.fn();
  const renderGroup = (edit = jest.fn()) =>
    render(
      <TemplateGroup
        title="Upper Lower"
        templates={[template, { ...template, id: 'lower', dayOfWeek: 1, name: 'Lower' }]}
        onPreview={preview}
        onEdit={edit}
      />,
    );
  it('starts collapsed and shows a chronological schedule', () => {
    const ui = renderGroup();
    expect(ui.queryByText('Upper')).toBeNull();
    expect(ui.getByText('2 days per week')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Expand Upper Lower'));
    expect(ui.getAllByText('Rest')).toHaveLength(5);
    expect(ui.getAllByLabelText(/^Preview /).map((row) => row.props.accessibilityLabel)).toEqual([
      'Preview Lower',
      'Preview Upper',
    ]);
    fireEvent.press(ui.getByLabelText('Collapse Upper Lower'));
    expect(ui.queryByText('Upper')).toBeNull();
  });
  it('previews a scheduled workout without starting it', () => {
    const ui = renderGroup();
    fireEvent.press(ui.getByLabelText('Expand Upper Lower'));
    fireEvent.press(ui.getByLabelText('Preview Upper'));
    expect(preview).toHaveBeenCalledWith(template);
    expect(mockPush).not.toHaveBeenCalled();
  });
  it('keeps editing in the management menu', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const edit = jest.fn();
    const ui = renderGroup(edit);
    fireEvent.press(ui.getByLabelText('Manage Upper Lower'));
    alert.mock.calls[0]?.[2]?.find((b) => b.text === 'Edit Split')?.onPress?.();
    expect(edit).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });
  it('keeps unscheduled workouts accessible', () => {
    const ui = render(
      <TemplateGroup
        title="Other Workouts"
        templates={[{ ...template, dayOfWeek: null }]}
        countNoun="workouts"
        onEdit={jest.fn()}
        onPreview={preview}
      />,
    );
    expect(ui.getByText('1 workout')).toBeTruthy();
    fireEvent.press(ui.getByLabelText('Expand Other Workouts'));
    expect(ui.getByLabelText('Preview Upper')).toBeTruthy();
  });
});
