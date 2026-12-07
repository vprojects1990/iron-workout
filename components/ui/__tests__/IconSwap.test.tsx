import React from 'react';
import { render } from '@testing-library/react-native';
import { IconSwap, swapIn } from '../IconSwap';

describe('IconSwap', () => {
  it('is still on first render and animates a new icon in when the name changes', () => {
    const utils = render(<IconSwap name="chevron-down" size={18} color="#000" />);
    expect(utils.getByTestId('icon-swap').props.entering).toBeUndefined();
    utils.rerender(<IconSwap name="chevron-up" size={18} color="#000" />);
    expect(utils.getByTestId('icon-swap').props.entering).toBe(swapIn);
  });

  it('starts the new icon hidden and small', () => {
    const { initialValues } = swapIn();
    expect(initialValues).toEqual({ opacity: 0, transform: [{ scale: 0.6 }] });
  });

  it('swaps without animating with Reduce Motion on', () => {
    const reanimated = jest.requireMock('react-native-reanimated');
    const original = reanimated.useReducedMotion;
    reanimated.useReducedMotion = () => true;
    try {
      const utils = render(<IconSwap name="calendar-outline" size={24} color="#000" />);
      utils.rerender(<IconSwap name="calendar" size={24} color="#000" />);
      expect(utils.getByTestId('icon-swap').props.entering).toBeUndefined();
    } finally {
      reanimated.useReducedMotion = original;
    }
  });
});
