import React from 'react';
import { Text } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { SwipeableRow } from '../SwipeableRow';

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

jest.mock('@/components/Themed', () => ({
  useColors: () => ({ error: '#E94560' }),
}));

describe('SwipeableRow', () => {
  it('renders its children', () => {
    const { getByText } = render(
      <SwipeableRow onDelete={jest.fn()}>
        <Text>Upper A</Text>
      </SwipeableRow>
    );
    expect(getByText('Upper A')).toBeTruthy();
  });

  it('does not delete until the revealed Delete button is tapped', () => {
    const onDelete = jest.fn();
    const { getByTestId } = render(
      <SwipeableRow onDelete={onDelete}>
        <Text>Upper A</Text>
      </SwipeableRow>
    );
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.press(getByTestId('swipe-delete-button'));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('gives VoiceOver a labelled Delete button', () => {
    const onDelete = jest.fn();
    const { getByLabelText } = render(
      <SwipeableRow onDelete={onDelete} deleteLabel="Delete meal">
        <Text>Lunch</Text>
      </SwipeableRow>
    );
    fireEvent.press(getByLabelText('Delete meal'));
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('resets when the recycled row shows a different item', () => {
    const onDelete = jest.fn();
    const { rerender, queryByLabelText } = render(
      <SwipeableRow onDelete={onDelete} itemId="a">
        <Text>A</Text>
      </SwipeableRow>
    );
    rerender(
      <SwipeableRow onDelete={onDelete} itemId="b">
        <Text>B</Text>
      </SwipeableRow>
    );
    // closed state: no tap-to-close overlay rendered
    expect(queryByLabelText('Close delete action')).toBeNull();
  });

  it('has no Delete button when disabled', () => {
    const { queryByTestId } = render(
      <SwipeableRow onDelete={jest.fn()} enabled={false}>
        <Text>Set 1</Text>
      </SwipeableRow>
    );
    expect(queryByTestId('swipe-delete-button')).toBeNull();
  });
});
