import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import { PulseConfirm } from '../PulseConfirm';

describe('PulseConfirm', () => {
  it('pulses its ring once when motion is allowed', () => {
    const reanimated = jest.requireMock('react-native-reanimated');
    const withTiming = jest.spyOn(reanimated, 'withTiming');
    const utils = render(
      <PulseConfirm color="#06D6A0" radius={44}>
        <Text>Done</Text>
      </PulseConfirm>
    );
    expect(utils.getByText('Done')).toBeTruthy();
    expect(utils.getByTestId('pulse-ring').props.pointerEvents).toBe('none');
    expect(withTiming).toHaveBeenCalledTimes(1);
    utils.rerender(
      <PulseConfirm color="#06D6A0" radius={44}>
        <Text>Done</Text>
      </PulseConfirm>
    );
    expect(withTiming).toHaveBeenCalledTimes(1);
    withTiming.mockRestore();
  });

  it('draws no ring and moves nothing with Reduce Motion on', () => {
    const reanimated = jest.requireMock('react-native-reanimated');
    const withTiming = jest.spyOn(reanimated, 'withTiming');
    const original = reanimated.useReducedMotion;
    reanimated.useReducedMotion = () => true;
    try {
      const utils = render(
        <PulseConfirm color="#06D6A0" radius={44}>
          <Text>Done</Text>
        </PulseConfirm>
      );
      expect(utils.getByText('Done')).toBeTruthy();
      expect(utils.queryByTestId('pulse-ring')).toBeNull();
      expect(withTiming).not.toHaveBeenCalled();
    } finally {
      reanimated.useReducedMotion = original;
      withTiming.mockRestore();
    }
  });
});
