import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { ExerciseCard } from '../ExerciseCard';

jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn(), warning: jest.fn(), selection: jest.fn() } }));
jest.mock('react-native-gesture-handler', () => {
  const { View } = require('react-native');
  const chain: Record<string, unknown> = {};
  ['enabled', 'activeOffsetX', 'failOffsetY', 'onStart', 'onUpdate', 'onEnd'].forEach(m => {
    chain[m] = () => chain;
  });
  return {
    Gesture: { Pan: () => chain },
    GestureDetector: ({ children }: { children: React.ReactNode }) => <View>{children}</View>,
  };
});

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
    const testID = node.props?.testID;
    const label = node.props?.accessibilityLabel;
    if (typeof testID === 'string' && testID.startsWith('rest-after-set')) out.push(testID);
    else if (typeof label === 'string' && /^Set \d/.test(label)) out.push(label.split(':')[0]);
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

describe('ExerciseCard swipe to delete', () => {
  it('gives every set, logged or not, a Delete button that removes that set', () => {
    const onRemoveSet = jest.fn();
    const { getByLabelText } = render(
      <ExerciseCard exercise={exercise} weightUnit="kg" onAddSet={noop} onRemoveSet={onRemoveSet} onCompleteSet={noop} onOpenMenu={noop} />
    );
    fireEvent.press(getByLabelText('Delete Bench Press set 1'));
    fireEvent.press(getByLabelText('Delete Bench Press set 3'));
    // Marked as swipes, so only a swipe (not the footer's Remove Set) counts as learning the gesture
    expect(onRemoveSet.mock.calls).toEqual([[1, 'swipe'], [3, 'swipe']]);
  });

  it('cannot delete the only set', () => {
    const single = { ...exercise, sets: [set(1, false)] };
    const { queryByLabelText } = render(
      <ExerciseCard exercise={single} weightUnit="kg" onAddSet={noop} onRemoveSet={noop} onCompleteSet={noop} onOpenMenu={noop} />
    );
    expect(queryByLabelText('Delete Bench Press set 1')).toBeNull();
  });
});

describe('ExerciseCard focus staging', () => {
  const done = { ...exercise, sets: [set(1, true), set(2, true)] };
  const card = (ex: typeof exercise, extra: Partial<React.ComponentProps<typeof ExerciseCard>> = {}) => (
    <ExerciseCard exercise={ex} weightUnit="kg" onAddSet={noop} onRemoveSet={noop} onCompleteSet={noop} onOpenMenu={noop} {...extra} />
  );
  const isDim = (utils: ReturnType<typeof render>) => utils.queryByTestId('exercise-card-dimmed') !== null;
  const touch = (x: number, y: number) => ({ nativeEvent: { pageX: x, pageY: y } });

  it('dims the sets of a finished exercise, never its header', () => {
    const utils = render(card(done));
    expect(isDim(utils)).toBe(true);
    expect(utils.getByTestId('exercise-card-body')).toHaveStyle({ opacity: 0.6 });
    expect(utils.getByTestId('exercise-card-dimmed')).not.toHaveStyle({ opacity: 0.6 });
    expect(utils.getByLabelText('Bench Press options')).toBeTruthy();
  });

  it('keeps an exercise with open sets at full strength', () => {
    const utils = render(card(exercise));
    expect(isDim(utils)).toBe(false);
    expect(utils.getByTestId('exercise-card-body')).not.toHaveStyle({ opacity: 0.6 });
  });

  it('keeps a finished exercise at full strength while a set is still saving', () => {
    const saving = { ...done, sets: [set(1, true), { ...set(2, true), dbSynced: false }] };
    expect(isDim(render(card(saving)))).toBe(false);
  });

  it('keeps it at full strength while its rest runs or a set is being corrected', () => {
    expect(isDim(render(card(done, { rest: { afterSetNumber: 2, seconds: 60, onAdjust: noop, onSkip: noop } })))).toBe(false);
    expect(isDim(render(card(done, { editingSetId: 'set-1' })))).toBe(false);
  });

  it('wakes on a tap, but not on a scroll that starts on the card', () => {
    const utils = render(card(done));
    const el = () => utils.getByTestId('exercise-card-dimmed');
    fireEvent(el(), 'touchStart', touch(100, 100));
    fireEvent(el(), 'touchEnd', touch(100, 160));
    expect(isDim(utils)).toBe(true);
    fireEvent(el(), 'touchStart', touch(100, 100));
    fireEvent(el(), 'touchEnd', touch(103, 102));
    expect(isDim(utils)).toBe(false);
  });

  it('dims again once its sets change and are all logged', () => {
    const utils = render(card(done));
    fireEvent(utils.getByTestId('exercise-card-dimmed'), 'touchStart', touch(0, 0));
    fireEvent(utils.getByTestId('exercise-card-dimmed'), 'touchEnd', touch(0, 0));
    expect(isDim(utils)).toBe(false);
    // An open set keeps it awake; logging it dims the card again
    utils.rerender(card({ ...done, sets: [set(1, true), set(2, true), set(3, false)] }));
    expect(isDim(utils)).toBe(false);
    utils.rerender(card({ ...done, sets: [set(1, true), set(2, true), set(3, true)] }));
    expect(isDim(utils)).toBe(true);
  });
});
