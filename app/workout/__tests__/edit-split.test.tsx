import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import EditSplitScreen from '../edit-split';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockApply = jest.fn();
const mockDeleteSplit = jest.fn(async () => {});

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ splitId: 'split-1' }),
  useRouter: () => ({ push: mockPush, back: mockBack }),
  useNavigation: () => ({ setOptions: jest.fn() }),
  useFocusEffect: jest.fn(),
}));
jest.mock('@/db/splitEdits', () => ({
  loadSplitForEdit: async () => ({
    name: 'Upper Lower',
    description: null,
    days: [
      { id: 'mon', name: 'Monday - Upper', dayOfWeek: 0, exerciseCount: 6, orderIndex: 0 },
      { id: 'tue', name: 'Tuesday - Lower', dayOfWeek: 1, exerciseCount: 5, orderIndex: 1 },
    ],
  }),
  loadExerciseCounts: () => new Map(),
  applySplitEdit: (...args: unknown[]) => mockApply(...args),
}));
let mockActiveTemplateId: string | null = null;
jest.mock('@/contexts/ActiveWorkoutContext', () => ({
  useActiveWorkoutContext: () => ({ activeWorkout: mockActiveTemplateId ? { templateId: mockActiveTemplateId } : null }),
}));
jest.mock('@/hooks/useWorkoutTemplates', () => ({
  useWorkoutMutations: () => ({ deleteWorkoutSplit: mockDeleteSplit }),
}));
jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/components/ui', () => {
  const { Pressable, Text, View } = require('react-native');
  return {
    Skeleton: ({ children }: any) => <View accessibilityLabel="Loading">{children}</View>,
    CardBones: () => <View />,
    SwipeableRow: ({ children, onDelete, deleteLabel }: any) => (
      <>
        {children}
        <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={deleteLabel} />
      </>
    ),
    Button: ({ title, onPress }: { title: string; onPress: () => void }) => (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={title}>
        <Text>{title}</Text>
      </Pressable>
    ),
    SheetHeader: ({ title, left, right }: any) => (
      <>
        <Text>{title}</Text>
        {left && <Pressable onPress={left.onPress} accessibilityRole="button" accessibilityLabel={left.label} />}
        {right && <Pressable onPress={right.onPress} accessibilityRole="button" accessibilityLabel={right.label} />}
      </>
    ),
  };
});
jest.mock('@/utils/haptics', () => ({ haptics: { selection: jest.fn(), warning: jest.fn(), success: jest.fn(), tap: jest.fn() } }));
jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  mockActiveTemplateId = null;
});

describe('Edit Split', () => {
  it('opens a day’s exercises in the day editor', async () => {
    const utils = render(<EditSplitScreen />);
    await waitFor(() => utils.getByDisplayValue('Upper'));
    fireEvent.press(utils.getByRole('button', { name: 'Edit exercises for Upper' }));
    expect(mockPush).toHaveBeenCalledWith('/workout/edit-template?templateId=mon');
  });

  it('saves a renamed day with its weekday prefix kept', async () => {
    const utils = render(<EditSplitScreen />);
    await waitFor(() => utils.getByDisplayValue('Upper'));
    fireEvent.changeText(utils.getByDisplayValue('Upper'), 'Push');
    fireEvent.press(utils.getByRole('button', { name: 'Save' }));
    expect(mockApply).toHaveBeenCalledWith(
      'split-1',
      expect.objectContaining({ updates: [{ id: 'mon', name: 'Monday - Push', dayOfWeek: 0, orderIndex: 0 }] })
    );
    expect(mockBack).toHaveBeenCalled();
  });

  it('closes without writing when nothing changed', async () => {
    const utils = render(<EditSplitScreen />);
    await waitFor(() => utils.getByDisplayValue('Upper'));
    fireEvent.press(utils.getByRole('button', { name: 'Save' }));
    expect(mockApply).not.toHaveBeenCalled();
    expect(mockBack).toHaveBeenCalled();
  });

  it('asks before deleting the split, then deletes it', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const utils = render(<EditSplitScreen />);
    await waitFor(() => utils.getByDisplayValue('Upper'));
    fireEvent.press(utils.getByRole('button', { name: 'Delete Split' }));
    expect(alert).toHaveBeenCalledWith('Delete Upper Lower?', 'Its 2 workouts will be deleted too. Your logged history stays.', expect.any(Array));
    expect(mockDeleteSplit).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    buttons.find(b => b.text === 'Delete')?.onPress?.();
    await waitFor(() => expect(mockDeleteSplit).toHaveBeenCalledWith('split-1'));
  });

  it('asks before saving the removal of a day that has exercises', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const utils = render(<EditSplitScreen />);
    await waitFor(() => utils.getByDisplayValue('Upper'));
    fireEvent.press(utils.getByRole('button', { name: 'Remove Lower' }));
    fireEvent.press(utils.getByRole('button', { name: 'Save' }));
    expect(mockApply).not.toHaveBeenCalled();
    expect(alert.mock.calls[0][0]).toBe('Remove 1 day?');
    const buttons = alert.mock.calls[0][2] as { text: string; onPress?: () => void }[];
    buttons.find(b => b.text === 'Remove and Save')?.onPress?.();
    expect(mockApply).toHaveBeenCalledWith('split-1', expect.objectContaining({ deletes: ['tue'] }));
  });

  it('won’t remove the day of a workout in progress, or delete its split', async () => {
    mockActiveTemplateId = 'tue';
    const alert = jest.spyOn(Alert, 'alert');
    const utils = render(<EditSplitScreen />);
    await waitFor(() => utils.getByDisplayValue('Upper'));
    fireEvent.press(utils.getByRole('button', { name: 'Remove Lower' }));
    expect(utils.getByDisplayValue('Lower')).toBeTruthy();
    fireEvent.press(utils.getByRole('button', { name: 'Delete Split' }));
    expect(alert.mock.calls.map(c => c[0])).toEqual([
      'Lower is in progress',
      'A workout from this split is in progress',
    ]);
    expect(mockDeleteSplit).not.toHaveBeenCalled();
  });

  it('explains what blocks a save', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    const utils = render(<EditSplitScreen />);
    await waitFor(() => utils.getByDisplayValue('Upper'));
    fireEvent.changeText(utils.getByDisplayValue('Upper Lower'), ' ');
    fireEvent.press(utils.getByRole('button', { name: 'Save' }));
    expect(alert).toHaveBeenCalledWith('Can’t save yet', 'Give the split a name.');
    expect(mockApply).not.toHaveBeenCalled();
  });
});
