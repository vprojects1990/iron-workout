import React from 'react';
import { StyleSheet } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { Button } from '../Button';
import { SegmentedControl } from '../SegmentedControl';

jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('expo-haptics', () => ({
  selectionAsync: jest.fn(),
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  NotificationFeedbackType: { Warning: 'warning' },
}));

describe('Button accessibility', () => {
  it('is announced as a button with its title', () => {
    const onPress = jest.fn();
    const utils = render(<Button title="Finish Workout" onPress={onPress} />);
    const button = utils.getByRole('button', { name: 'Finish Workout' });
    expect(button.props.accessibilityState).toEqual({ disabled: false, busy: false });
  });

  it('keeps its name and says it is busy while loading', () => {
    const utils = render(<Button title="Save" onPress={jest.fn()} loading />);
    const button = utils.getByRole('button', { name: 'Save' });
    expect(button.props.accessibilityState).toEqual({ disabled: true, busy: true });
  });
});

describe('SegmentedControl accessibility', () => {
  const options = [
    { label: 'kg', value: 'kg' },
    { label: 'lbs', value: 'lbs' },
  ];

  it('is a tab bar of buttons whose selected one is announced', () => {
    const utils = render(<SegmentedControl options={options} selectedValue="kg" onValueChange={jest.fn()} />);
    // The container isn't a single VoiceOver element (its segments are), so read its role directly
    expect((utils.toJSON() as { props: { accessibilityRole?: string } }).props.accessibilityRole).toBe('tabbar');
    const segments = utils.getAllByRole('button');
    expect(segments).toHaveLength(2);
    expect(segments[0]?.props.accessibilityState).toEqual({ selected: true });
    expect(segments[1]?.props.accessibilityState).toEqual({ selected: false });
  });

  it('makes each whole segment a 44 pt target', () => {
    const utils = render(<SegmentedControl options={options} selectedValue="kg" onValueChange={jest.fn()} />);
    const style = StyleSheet.flatten(utils.getAllByRole('button')[1]?.props.style);
    expect(style.minHeight).toBe(44);
  });

  it('changes value when another segment is tapped', () => {
    const onValueChange = jest.fn();
    const utils = render(<SegmentedControl options={options} selectedValue="kg" onValueChange={onValueChange} />);
    fireEvent.press(utils.getByText('lbs'));
    expect(onValueChange).toHaveBeenCalledWith('lbs');
  });
});
