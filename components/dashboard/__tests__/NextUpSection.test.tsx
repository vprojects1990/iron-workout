import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { NextUpSection } from '../NextUpSection';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return { Text, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn() } }));

const rows = [
  { exerciseId: 'row', name: 'Barbell Row', kind: 'stalled' as const, label: 'Stalled', detail: '70 × 8 · 3 sessions at 70 kg', spoken: '70 kg for 8 reps, 3 sessions at 70 kg', tone: 'attention' as const },
];

beforeEach(() => jest.clearAllMocks());

describe('NextUpSection', () => {
  it('names the session and opens a lift’s history', () => {
    const utils = render(<NextUpSection name="Upper B" when="Today" rows={rows} onSeeInsights={jest.fn()} />);
    expect(utils.getByText('Next up: Upper B')).toBeTruthy();
    expect(utils.getByText('70 × 8 · 3 sessions at 70 kg')).toBeTruthy();
    // VoiceOver hears words, not "×" and "·"
    fireEvent.press(utils.getByRole('button', { name: 'Barbell Row, Stalled. 70 kg for 8 reps, 3 sessions at 70 kg' }));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise/[id]', params: { id: 'row' } });
  });

  it('marks the title as a header for VoiceOver', () => {
    const utils = render(<NextUpSection name="Upper B" when="Today" rows={rows} onSeeInsights={jest.fn()} />);
    expect(utils.getByRole('header', { name: 'Next up: Upper B, Today' })).toBeTruthy();
  });

  it('says what to do when there is no history yet', () => {
    const utils = render(<NextUpSection name="Upper B" when="Today" rows={[]} onSeeInsights={jest.fn()} />);
    expect(utils.getByText('Log Upper B twice to see how each lift is moving.')).toBeTruthy();
  });

  it('links to Insights', () => {
    const onSeeInsights = jest.fn();
    const utils = render(<NextUpSection name="Upper B" when="Today" rows={rows} onSeeInsights={onSeeInsights} />);
    fireEvent.press(utils.getByRole('button', { name: 'See Insights' }));
    expect(onSeeInsights).toHaveBeenCalled();
  });
});
