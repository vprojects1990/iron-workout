import React from 'react';
import { StyleSheet } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { SessionCard } from '../history';

const mockPush = jest.fn();
const mockDetails = [
  { exerciseId: 'curl', name: 'Seated Leg Curl', equipment: 'machine', isPR: false, sets: [{ weight: 52, reps: 7, isPR: false }, { weight: 58, reps: 6, isPR: false }] },
  { exerciseId: 'thrust', name: 'Hip Thrust', equipment: 'barbell', isPR: true, sets: [{ weight: 150, reps: 7, isPR: false }, { weight: 160, reps: 7, isPR: true }] },
  { exerciseId: 'press', name: 'Leg Press', equipment: 'machine', isPR: false, sets: [{ weight: 105, reps: 7, isPR: false }] },
];

jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush }), useFocusEffect: jest.fn() }));
jest.mock('@/hooks/useWorkoutHistory', () => ({
  useWorkoutDetails: () => ({ details: mockDetails, loading: false }),
  useWorkoutHistory: jest.fn(),
  useHistoryMutations: jest.fn(),
}));
jest.mock('@/hooks/useWorkoutDashboard', () => ({ useWorkoutDashboard: jest.fn() }));
jest.mock('@/hooks/useSettings', () => ({ useSettings: jest.fn(), convertWeight: (kg: number) => kg }));
jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: (_t, k) => (k === 'separator' ? '#E5E5EA' : '#000000') }) };
});
jest.mock('@/components/ui', () => ({ Button: () => null, SwipeableRow: ({ children }: any) => children }));
jest.mock('@/components/ui/PRTag', () => {
  const { Text } = require('react-native');
  return { PRTag: ({ count }: { count?: number }) => <Text>{count === undefined ? 'PR' : `${count} PR`}</Text> };
});
jest.mock('@/components/ui/Chip', () => ({ Chip: () => null }));
jest.mock('@/utils/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('@/utils/errorLog', () => ({ logError: jest.fn() }));
jest.mock('@shopify/flash-list', () => ({ FlashList: () => null }));

const item = {
  id: 'sess1',
  templateName: 'Tuesday - Lower',
  completedAt: new Date('2026-12-01T18:00:00'),
  durationSeconds: 3420,
  exerciseCount: 3,
  totalSets: 4,
  prCount: 1,
} as any;

const renderCard = () =>
  render(<SessionCard item={item} unit="kg" expanded onToggle={jest.fn()} refreshKey={0} />);

describe('History SessionCard, expanded', () => {
  it('separates exercises with hairlines between them, not above the first', () => {
    const blocks = renderCard().getAllByTestId('history-exercise');
    expect(blocks).toHaveLength(3);
    const tops = blocks.map(b => StyleSheet.flatten(b.props.style).borderTopWidth ?? 0);
    expect(tops[0]).toBe(0);
    expect(tops[1]).toBeGreaterThan(0);
    expect(tops[2]).toBeGreaterThan(0);
    expect(StyleSheet.flatten(blocks[1]!.props.style).borderTopColor).toBe('#E5E5EA');
  });

  it('reads each exercise to VoiceOver as one item', () => {
    const blocks = renderCard().getAllByTestId('history-exercise');
    expect(blocks[0]!.props.accessibilityLabel).toBe('Seated Leg Curl, Pin-loaded machine. Set 1: 52 kg for 7. Set 2: 58 kg for 6');
    expect(blocks[1]!.props.accessibilityLabel).toBe(
      'Hip Thrust, personal record, Barbell. Set 1: 150 kg for 7. Set 2: 160 kg for 7, personal record'
    );
  });

  it('keeps Edit Sets on its own row below a hairline, and it opens the editor', () => {
    const utils = renderCard();
    expect(StyleSheet.flatten(utils.getByTestId('history-edit-row').props.style).borderTopWidth).toBeGreaterThan(0);
    fireEvent.press(utils.getByLabelText(/^Edit sets for Tuesday - Lower/));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/workout/edit-session', params: { sessionId: 'sess1' } });
  });
});

describe('History SessionCard, refined', () => {
  it('lists sets one per line, numbered, and marks only the set that set the PR', () => {
    const utils = renderCard();
    expect(utils.getByText('150')).toBeTruthy();
    expect(utils.getByText('160')).toBeTruthy();
    expect(utils.getAllByTestId('history-pr-set')).toHaveLength(1);
  });

  it('opens the tapped exercise history', () => {
    fireEvent.press(renderCard().getAllByTestId('history-exercise')[1]);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/exercise/[id]', params: { id: 'thrust', source: 'history' } });
  });

  it('shows the equipment beside the exercise name', () => {
    expect(renderCard().getAllByText('Pin-loaded machine')).toHaveLength(2);
  });

  it('shows how many PRs the workout set in its header', () => {
    expect(renderCard().getByText('1 PR')).toBeTruthy();
  });

  it('has no PR badge when the workout set none', () => {
    const utils = render(<SessionCard item={{ ...item, prCount: 0 }} unit="kg" expanded={false} onToggle={jest.fn()} refreshKey={0} />);
    expect(utils.queryByText('1 PR')).toBeNull();
  });
});
