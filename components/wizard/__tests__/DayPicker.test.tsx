import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { DayPicker } from '../DayPicker';

jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Warning: 'warning' },
}));
jest.mock('@/hooks/usePressScale', () => ({
  usePressScale: () => ({ animatedStyle: {}, handlePressIn: jest.fn(), handlePressOut: jest.fn() }),
}));
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn(), press: jest.fn(), warning: jest.fn() } }));

describe('DayPicker', () => {
  it('says a missing workout name under the field, not in an alert', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const onAddDay = jest.fn();
    const utils = render(<DayPicker workoutDays={[]} onAddDay={onAddDay} onRemoveDay={jest.fn()} />);
    fireEvent.press(utils.getByText('Mon'));
    fireEvent.press(utils.getByText('Add'));
    expect(utils.getByText('Enter a workout name, like Upper or Push')).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
    expect(onAddDay).not.toHaveBeenCalled();
    // Typing clears it
    fireEvent.changeText(utils.getByLabelText('Workout name'), 'Upper');
    expect(utils.queryByText('Enter a workout name, like Upper or Push')).toBeNull();
    alert.mockRestore();
  });
});
