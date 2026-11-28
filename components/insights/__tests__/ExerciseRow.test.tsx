import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { ExerciseRow } from '../ExerciseRow';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return { Text, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});

const progress = {
  exerciseId: 'bench-press-barbell',
  exerciseName: 'Bench Press',
  equipment: 'barbell',
  primaryMuscle: 'chest',
  status: 'progressing',
  lastWeight: 80,
  previousWeight: 77.5,
  weightTrend: [75, 77.5, 80],
} as never;

describe('ExerciseRow', () => {
  it('opens the exercise’s history when tapped', () => {
    const { getByRole } = render(<ExerciseRow progress={progress} unit="kg" isLast />);
    fireEvent.press(getByRole('button'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise/[id]', params: { id: 'bench-press-barbell' } });
  });
});
