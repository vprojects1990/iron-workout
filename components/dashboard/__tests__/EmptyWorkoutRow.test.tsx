import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { EmptyWorkoutRow } from '../EmptyWorkoutRow';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return { Text, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn() } }));

describe('EmptyWorkoutRow', () => {
  it('starts an empty workout', () => {
    const utils = render(<EmptyWorkoutRow />);
    fireEvent.press(utils.getByRole('button', { name: 'Start an Empty Workout' }));
    expect(mockPush).toHaveBeenCalledWith('/workout/empty');
  });
});
