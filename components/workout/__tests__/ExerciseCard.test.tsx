import React from 'react';
import { render } from '@testing-library/react-native';
import { ExerciseCard } from '../ExerciseCard';

jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn(), warning: jest.fn() } }));

const set = (n: number, completed: boolean) => ({
  id: completed ? `set-${n}` : `pending-${n}`,
  setNumber: n,
  reps: completed ? 8 : null,
  weight: completed ? 80 : null,
  completed,
  dbSynced: completed,
});

const exercise = {
  id: 'bench-1',
  exerciseId: 'bench',
  name: 'Bench Press',
  equipment: 'barbell',
  sets: [set(1, true), set(2, true), set(3, false)],
  settings: { restSecondsOverride: null, weightUnitOverride: null },
};

const noop = () => {};
const renderCard = (rest?: { afterSetNumber: number }) =>
  render(
    <ExerciseCard
      exercise={exercise}
      weightUnit="kg"
      onAddSet={noop}
      onRemoveSet={noop}
      onCompleteSet={noop}
      onOpenMenu={noop}
      rest={rest ? { ...rest, seconds: 75, onAdjust: noop, onSkip: noop } : undefined}
    />
  );

/** Test ids of set rows and the timer, in render order. */
function order(utils: ReturnType<typeof renderCard>): string[] {
  const out: string[] = [];
  const walk = (node: any) => {
    if (!node || typeof node !== 'object') return;
    const id = node.props?.testID ?? node.props?.accessibilityLabel;
    if (typeof id === 'string' && (id.startsWith('rest-after-set') || /^Set \d/.test(id))) out.push(id.startsWith('Set') ? id.split(':')[0] : id);
    (node.children ?? []).forEach(walk);
  };
  walk(utils.toJSON());
  return [...new Set(out)];
}

describe('ExerciseCard rest timer', () => {
  it('sits directly under the set it follows', () => {
    const utils = renderCard({ afterSetNumber: 2 });
    expect(utils.getByText('1:15')).toBeTruthy();
    const seq = order(utils);
    const timer = seq.indexOf('rest-after-set-2');
    expect(timer).toBeGreaterThan(0);
    expect(seq[timer - 1]).toBe('Set 2');
  });

  it('can follow the last set', () => {
    const utils = renderCard({ afterSetNumber: 3 });
    const seq = order(utils);
    expect(seq[seq.length - 1]).toBe('rest-after-set-3');
  });

  it('shows nothing without a running rest', () => {
    const utils = renderCard();
    expect(utils.queryByText('Rest')).toBeNull();
    expect(order(utils).some(id => id.startsWith('rest'))).toBe(false);
  });
});
