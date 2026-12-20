import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { ExerciseCard } from '../ExerciseCard';

jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/utils/haptics', () => ({ haptics: { tap: jest.fn(), warning: jest.fn(), selection: jest.fn(), success: jest.fn() } }));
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

type S = { id: string; setNumber: number; reps: number | null; weight: number | null; completed: boolean; dbSynced: boolean; isWarmup?: boolean; rir?: number | null };
const logged = (n: number, extra: Partial<S> = {}): S => ({ id: `set-${n}`, setNumber: n, reps: 8, weight: 80, completed: true, dbSynced: true, ...extra });
const open = (n: number, extra: Partial<S> = {}): S => ({ id: `pending-${n}`, setNumber: n, reps: null, weight: null, completed: false, dbSynced: false, ...extra });

const noop = () => {};
function renderCard(sets: S[], props: Partial<React.ComponentProps<typeof ExerciseCard>> = {}) {
  return render(
    <ExerciseCard
      exercise={{ id: 'row-1', exerciseId: 'row', name: 'Row', equipment: 'barbell', sets, settings: { restSecondsOverride: null, weightUnitOverride: null } }}
      weightUnit="kg"
      onAddSet={noop}
      onRemoveSet={noop}
      onCompleteSet={noop}
      onOpenMenu={noop}
      {...props}
    />
  );
}

it('shows matching history for the next set and keeps removal out of the footer', () => {
  const card = renderCard([logged(1), open(2)], {
    nextId: 'pending-2',
    previousSets: [{ weight: 60, reps: 10 }, { weight: 80, reps: 8 }],
  });
  expect(card.getByText('Last time · 80 kg × 8')).toBeTruthy();
  expect(card.queryByText('Remove Set')).toBeNull();
});

describe('effort after a set', () => {
  it('the rest row asks how hard it was; once rated, only the timer stays', () => {
    const onSetEffort = jest.fn();
    const rest = { afterSetNumber: 1, seconds: 80, onAdjust: noop, onSkip: noop };
    const utils = renderCard([logged(1), open(2)], { rest, onSetEffort });
    expect(utils.queryByTestId('effort-1')).toBeNull();
    fireEvent.press(utils.getByText('Rate effort'));
    fireEvent.press(utils.getByTestId('effort-1'));
    expect(onSetEffort).toHaveBeenLastCalledWith(1, 1);
    const rated = renderCard([logged(1, { rir: 1 }), open(2)], { rest, onSetEffort });
    expect(rated.queryByTestId('effort-1')).toBeNull();
    expect(rated.getByTestId('rest-after-set-1')).toBeTruthy();
    expect(rated.getByTestId('effort-tag-1').props.children).toBe('1 left');
  });

  it('editing a set during its rest keeps one set of chips, under the timer', () => {
    const rest = { afterSetNumber: 1, seconds: 80, onAdjust: noop, onSkip: noop };
    const props = { rest, onSetEffort: jest.fn(), onUpdateSet: noop, onEditSet: noop, editingSetId: 'set-1' };
    const unrated = renderCard([logged(1), open(2)], props);
    expect(unrated.getAllByTestId('effort-1')).toHaveLength(1);
    expect(unrated.getByTestId('save-set-1')).toBeTruthy();
    // Rated: the chips come back while editing so the rating can be changed
    expect(renderCard([logged(1, { rir: 2 }), open(2)], props).getAllByTestId('effort-1')).toHaveLength(1);
    // No rest under it: the edit row has the chips
    expect(renderCard([logged(1, { rir: 2 }), open(2)], { ...props, rest: undefined }).getAllByTestId('effort-1')).toHaveLength(1);
  });

  it('shows the rating on the logged set, and never asks after a warm-up', () => {
    const utils = renderCard([logged(1, { rir: 0 })]);
    expect(utils.getByTestId('effort-tag-1').props.children).toBe('Max');
    const rest = { afterSetNumber: 1, seconds: 80, onAdjust: noop, onSkip: noop };
    const warm = renderCard([logged(1, { isWarmup: true }), open(2)], { rest, onSetEffort: jest.fn() });
    expect(warm.queryByTestId('effort-1')).toBeNull();
  });
});

describe('warm-up sets', () => {
  it('shows W and numbers the working sets from 1', () => {
    const utils = renderCard([open(1, { isWarmup: true }), open(2), open(3)]);
    expect(utils.getByTestId('set-number-1')).toHaveTextContent('W');
    expect(utils.getByTestId('set-number-2')).toHaveTextContent('1');
    expect(utils.getByTestId('set-number-3')).toHaveTextContent('2');
  });

  it('a long press on the set number toggles warm-up', () => {
    const onToggleWarmup = jest.fn();
    const utils = renderCard([open(1), logged(2, { isWarmup: true })], { onToggleWarmup });
    fireEvent(utils.getByTestId('set-number-1'), 'longPress');
    expect(onToggleWarmup).toHaveBeenLastCalledWith(1, true);
    fireEvent(utils.getByTestId('set-number-2'), 'longPress');
    expect(onToggleWarmup).toHaveBeenLastCalledWith(2, false);
  });

  it('a warm-up gets last time’s warm-up as its placeholder, the working set last time’s working set', () => {
    const utils = renderCard([open(1, { isWarmup: true }), open(2)], {
      previousSets: [{ weight: 40, reps: 10, isWarmup: true }, { weight: 80, reps: 8 }],
    });
    expect(utils.getByLabelText('Warm-up set weight in kg, last time 40')).toBeTruthy();
    expect(utils.getByLabelText('Set 1 weight in kg, last time 80')).toBeTruthy();
  });
});

describe('suggested increase', () => {
  const suggestion = { text: 'Add weight: 82.5 kg (+2.5)', prefill: { weight: 82.5, reps: 8 } };

  it('says what to lift and pre-fills open working sets (not warm-ups, not logged sets)', () => {
    const onCompleteSet = jest.fn();
    const utils = renderCard([open(1, { isWarmup: true }), open(2)], {
      suggestion,
      onCompleteSet,
      previousSets: [{ weight: 40, reps: 10, isWarmup: true }, { weight: 80, reps: 12 }],
    });
    expect(utils.getByTestId('suggestion')).toHaveTextContent(/Add weight: 82.5 kg \(\+2.5\)/);
    expect(utils.getByLabelText('Set 1 weight in kg, suggested 82.5')).toBeTruthy();
    expect(utils.getByLabelText('Warm-up set weight in kg, last time 40')).toBeTruthy();
    // Empty boxes log the suggestion
    fireEvent.press(utils.getByTestId('log-set-2'));
    expect(onCompleteSet).toHaveBeenCalledWith(2, 8, 82.5);
  });
});
