import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import EditSessionScreen from '../edit-session';

const mockBack = jest.fn();
const mockApply = jest.fn();

const mockSession = { id: 'sess1', templateName: 'Upper A', completedAt: new Date('2026-11-24T19:00:00Z') };
const mockSets = [
  { id: 'set-100-1', exerciseId: 'bench', setNumber: 1, weight: 80, reps: 8 },
  { id: 'set-101-2', exerciseId: 'bench', setNumber: 2, weight: 80, reps: 8 },
  { id: 'set-102-1', exerciseId: 'row', setNumber: 1, weight: 60, reps: 10 },
];

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ sessionId: 'sess1' }),
  useRouter: () => ({ back: mockBack }),
  useNavigation: () => ({ setOptions: jest.fn() }),
}));

// db.select(...).from(table).where(...).all(): the first call reads the session, the second the sets
jest.mock('@/db', () => {
  let call = 0;
  return {
    db: {
      select: () => ({
        from: () => ({
          where: () => ({ all: () => (call++ % 2 === 0 ? [mockSession] : mockSets) }),
        }),
      }),
    },
  };
});
jest.mock('@/db/queries', () => ({
  fetchExercisesByIds: () => [
    { id: 'bench', name: 'Bench Press' },
    { id: 'row', name: 'Barbell Row' },
  ],
}));
jest.mock('@/db/sessionEdits', () => ({ applySessionDiff: (...a: unknown[]) => mockApply(...a) }));
jest.mock('@/hooks/useSettings', () => ({
  useSettings: () => ({ settings: { weightUnit: 'kg' }, loading: false }),
  convertWeight: (kg: number) => kg,
  convertToKg: (n: number) => n,
}));
jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/components/ui', () => {
  const { View, Pressable, Text } = require('react-native');
  return {
    Skeleton: ({ children }: any) => <View accessibilityLabel="Loading">{children}</View>,
    CardBones: () => <View />,
    SheetHeader: ({ left, right }: any) => (
      <View>
        <Pressable onPress={left.onPress} accessibilityRole="button"><Text>{left.label}</Text></Pressable>
        <Pressable onPress={right.onPress} accessibilityRole="button"><Text>{right.label}</Text></Pressable>
      </View>
    ),
    // Stand-in for the swipe: a Delete button that calls onDelete
    SwipeableRow: ({ children, onDelete, deleteLabel }: any) => (
      <View>
        {children}
        <Pressable onPress={onDelete} accessibilityRole="button" accessibilityLabel={deleteLabel}><Text>Delete</Text></Pressable>
      </View>
    ),
  };
});
jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));

beforeEach(() => {
  mockBack.mockClear();
  mockApply.mockClear();
});

describe('EditSessionScreen', () => {
  it('shows each exercise’s sets', () => {
    const { getByText, getByLabelText } = render(<EditSessionScreen />);
    expect(getByText('Bench Press')).toBeTruthy();
    expect(getByText('Barbell Row')).toBeTruthy();
    expect(getByLabelText('Bench Press, set 2, weight in kg').props.value).toBe('80');
  });

  it('saves a changed weight, a deleted set and an added set in one go', () => {
    const { getByLabelText, getByText } = render(<EditSessionScreen />);
    fireEvent.changeText(getByLabelText('Bench Press, set 2, weight in kg'), '82.5');
    fireEvent.press(getByLabelText('Delete Bench Press set 1'));
    fireEvent.press(getByLabelText('Add a set to Barbell Row'));
    fireEvent.press(getByText('Save'));

    expect(mockApply).toHaveBeenCalledWith('sess1', {
      deletes: ['set-100-1'],
      updates: [{ id: 'set-101-2', setNumber: 1, weight: 82.5, reps: 8 }],
      inserts: [{ exerciseId: 'row', setNumber: 2, weight: 60, reps: 10 }],
    });
    expect(mockBack).toHaveBeenCalled();
  });

  it('flags invalid sets instead of saving', () => {
    const { getByLabelText, getByText } = render(<EditSessionScreen />);
    fireEvent.changeText(getByLabelText('Barbell Row, set 1, reps'), '0');
    fireEvent.press(getByText('Save'));
    expect(mockApply).not.toHaveBeenCalled();
    expect(getByText('Reps must be 1–999')).toBeTruthy();
  });

  it('won’t save a workout with no sets left', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const utils = render(<EditSessionScreen />);
    const { getByText } = utils;
    const { getByLabelText } = utils;
    fireEvent.press(getByLabelText('Delete Bench Press set 1'));
    fireEvent.press(getByLabelText('Delete Bench Press set 1')); // the second set is now first
    fireEvent.press(getByLabelText('Delete Barbell Row set 1'));
    fireEvent.press(getByText('Save'));
    expect(alert).toHaveBeenCalledWith('A workout needs at least one set', expect.any(String));
    expect(mockApply).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});
