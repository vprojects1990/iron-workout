import React from 'react';
import { render } from '@testing-library/react-native';
import { NextUpRows } from '../NextUpRows';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  // Each colour is its token name, so the test can see which one a label uses
  return { Text, useColors: () => new Proxy({}, { get: (_, key) => String(key) }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn() } }));

const row = (exerciseId: string, label: string, tone: 'progress' | 'attention' | 'neutral') => ({
  exerciseId, name: exerciseId, kind: 'holding' as const, label, detail: '60 × 10', spoken: '60 kg for 10 reps', tone,
});

describe('NextUpRows', () => {
  it('colours each status as Insights does', () => {
    const utils = render(
      <NextUpRows rows={[row('a', 'Add weight', 'progress'), row('b', 'Stalled', 'attention'), row('c', 'Holding', 'neutral')]} />
    );
    expect(utils.getByText('Add weight')).toHaveStyle({ color: 'successText' });
    expect(utils.getByText('Stalled')).toHaveStyle({ color: 'warningText' });
    expect(utils.getByText('Holding')).toHaveStyle({ color: 'textSecondary' });
  });
});
