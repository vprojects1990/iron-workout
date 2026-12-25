import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { TemplateRow, TemplateGroup } from '../workout';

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
jest.mock('@/components/dashboard', () => ({ TodayCard: () => null, WeekStrip: () => null, EmptyWorkoutRow: () => null, deriveTodayState: jest.fn(), liftsMatchHero: jest.fn() }));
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

describe('Workout tab split header', () => {
  const renderGroup = (onEdit = jest.fn()) =>
    render(
      <TemplateGroup
        title="Upper Lower"
        templates={[template, { ...template, id: 'lower', name: 'Lower' }]}
        onDeleteTemplate={jest.fn()}
        editLabel="Edit Split"
        onEdit={onEdit}
      />
    );

  it('has Edit Split and the chevron, and no delete button', () => {
    const utils = renderGroup();
    expect(utils.getByText('Edit Split')).toBeTruthy();
    expect(utils.getByRole('button', { name: 'Collapse Upper Lower' })).toBeTruthy();
    expect(utils.queryByRole('button', { name: 'Delete Upper Lower' })).toBeNull();
  });

  it('opens Edit Split', () => {
    const onEdit = jest.fn();
    const utils = renderGroup(onEdit);
    fireEvent.press(utils.getByRole('button', { name: 'Edit Split, Upper Lower' }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('shows the number of days when there is no description', () => {
    expect(renderGroup().getByText('2 days')).toBeTruthy();
  });

  it('counts workouts, not days, in the Other Workouts group', () => {
    const utils = render(
      <TemplateGroup title="Other Workouts" templates={[template]} onDeleteTemplate={jest.fn()} editLabel="Edit" countNoun="workouts" onEdit={jest.fn()} />
    );
    expect(utils.getByText('1 workout')).toBeTruthy();
  });
});

it('opens the template editor from a scheduled day and leaves rest days disabled', () => {
  const ui = render(<TemplateGroup title="Weekly" templates={[template]} onDeleteTemplate={jest.fn()}
    editLabel="Edit Split" onEdit={jest.fn()} />);
  expect(ui.getAllByText('Rest')).toHaveLength(6);
  fireEvent.press(ui.getByLabelText('Mon, rest'));
  expect(mockPush).not.toHaveBeenCalled();
  fireEvent.press(ui.getByLabelText('Thu, edit Upper'));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/workout/edit-template', params: { templateId: 'upper' } });
});
