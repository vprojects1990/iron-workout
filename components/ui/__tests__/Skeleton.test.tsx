import React from 'react';
import { render } from '@testing-library/react-native';
import { Skeleton, Bone, CardBones } from '../Skeleton';

jest.mock('@/components/Themed', () => ({ useColors: () => new Proxy({}, { get: () => '#E5E5EA' }) }));

describe('Skeleton', () => {
  it('is one "Loading" element for VoiceOver, with its blocks hidden', () => {
    const utils = render(
      <Skeleton>
        <Bone />
        <CardBones header rows={2} />
      </Skeleton>
    );
    const group = utils.getByTestId('skeleton');
    expect(group.props.accessibilityLabel).toBe('Loading');
    expect(group.props.accessible).toBe(true);
    expect(utils.getByLabelText('Loading')).toBeTruthy();
    const bones = utils.getByTestId('skeleton-bones', { includeHiddenElements: true });
    expect(bones.props.importantForAccessibility).toBe('no-hide-descendants');
    expect(bones.props.accessibilityElementsHidden).toBe(true);
  });

  it('pulses when motion is allowed', () => {
    const reanimated = jest.requireMock('react-native-reanimated');
    const withRepeat = jest.spyOn(reanimated, 'withRepeat');
    render(
      <Skeleton>
        <Bone />
      </Skeleton>
    );
    expect(withRepeat).toHaveBeenCalled();
    withRepeat.mockRestore();
  });

  it('stays still with Reduce Motion on', () => {
    const reanimated = jest.requireMock('react-native-reanimated');
    const withRepeat = jest.spyOn(reanimated, 'withRepeat');
    const original = reanimated.useReducedMotion;
    reanimated.useReducedMotion = () => true;
    render(
      <Skeleton>
        <Bone />
      </Skeleton>
    );
    expect(withRepeat).not.toHaveBeenCalled();
    reanimated.useReducedMotion = original;
    withRepeat.mockRestore();
  });
});
