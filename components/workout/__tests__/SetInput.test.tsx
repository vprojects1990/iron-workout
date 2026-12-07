import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { SetInput, resolveSetValues } from '../SetInput';

jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return {
    Text,
    useColors: () => new Proxy({}, { get: () => '#000000' }),
  };
});

jest.mock('@/utils/haptics', () => ({
  haptics: { warning: jest.fn(), tap: jest.fn(), success: jest.fn() },
}));

const pendingSet = { setNumber: 1, reps: null, weight: null, completed: false };

describe('resolveSetValues', () => {
  it('uses typed values over previous ones', () => {
    expect(resolveSetValues('85', '6', { weight: 80, reps: 8 })).toEqual({ weight: 85, reps: 6 });
  });

  it('falls back to previous values for empty fields', () => {
    expect(resolveSetValues('', '', { weight: 80, reps: 8 })).toEqual({ weight: 80, reps: 8 });
    expect(resolveSetValues('82.5', '', { weight: 80, reps: 8 })).toEqual({ weight: 82.5, reps: 8 });
  });

  it('accepts a comma decimal separator', () => {
    expect(resolveSetValues('82,5', '5', undefined)).toEqual({ weight: 82.5, reps: 5 });
  });

  it('rejects malformed or out-of-range input', () => {
    expect(resolveSetValues('Infinity', '5', undefined)).toEqual({ missing: ['weight'] });
    expect(resolveSetValues('12abc', '5', undefined)).toEqual({ missing: ['weight'] });
    expect(resolveSetValues('1.2.3', '5', undefined)).toEqual({ missing: ['weight'] });
    expect(resolveSetValues('5000', '5', undefined)).toEqual({ missing: ['weight'] });
    expect(resolveSetValues('80', '99999', undefined)).toEqual({ missing: ['reps'] });
    expect(resolveSetValues('80', '8.5', undefined)).toEqual({ missing: ['reps'] });
  });

  it('reports missing fields when there is nothing to fall back to', () => {
    expect(resolveSetValues('', '', undefined)).toEqual({ missing: ['weight', 'reps'] });
    expect(resolveSetValues('60', '0', undefined)).toEqual({ missing: ['reps'] });
  });
});

describe('SetInput', () => {
  it('shows last session values as placeholders', () => {
    const { getByPlaceholderText } = render(
      <SetInput set={pendingSet} weightUnit="kg" previousSet={{ weight: 80, reps: 8 }} onComplete={jest.fn()} />
    );
    expect(getByPlaceholderText('80')).toBeTruthy();
    expect(getByPlaceholderText('8')).toBeTruthy();
  });

  it('logs last session values with one tap', () => {
    const onComplete = jest.fn();
    const { getByTestId } = render(
      <SetInput set={pendingSet} weightUnit="kg" previousSet={{ weight: 80, reps: 8 }} onComplete={onComplete} />
    );
    fireEvent.press(getByTestId('log-set-1'));
    expect(onComplete).toHaveBeenCalledWith(8, 80);
  });

  it('shows previous weight in lbs when the unit is lbs', () => {
    const { getByPlaceholderText } = render(
      <SetInput set={pendingSet} weightUnit="lbs" previousSet={{ weight: 100, reps: 5 }} onComplete={jest.fn()} />
    );
    expect(getByPlaceholderText('220.5')).toBeTruthy();
  });

  it('does not log when there is no value and no previous set', () => {
    const onComplete = jest.fn();
    const { getByTestId } = render(<SetInput set={pendingSet} weightUnit="kg" onComplete={onComplete} />);
    fireEvent.press(getByTestId('log-set-1'));
    expect(onComplete).not.toHaveBeenCalled();
  });
});

describe('SetInput: correcting a logged set', () => {
  const logged = { setNumber: 2, reps: 8, weight: 80, completed: true };
  const props = { set: logged, weightUnit: 'kg' as const, onComplete: jest.fn() };

  it('opens the editor when a logged set is tapped', () => {
    const onStartEdit = jest.fn();
    const { getByTestId } = render(<SetInput {...props} canEdit onStartEdit={onStartEdit} />);
    fireEvent.press(getByTestId('logged-set-2'));
    expect(onStartEdit).toHaveBeenCalled();
  });

  it("can't be opened while the set is still saving", () => {
    const onStartEdit = jest.fn();
    const { getByTestId } = render(<SetInput {...props} canEdit={false} onStartEdit={onStartEdit} />);
    fireEvent.press(getByTestId('logged-set-2'));
    expect(onStartEdit).not.toHaveBeenCalled();
  });

  it('starts with the logged values, in the display unit', () => {
    const { getByDisplayValue } = render(<SetInput {...props} weightUnit="lbs" editing canEdit />);
    expect(getByDisplayValue('176.4')).toBeTruthy();
    expect(getByDisplayValue('8')).toBeTruthy();
  });

  it('saves a corrected rep count and keeps the stored weight', () => {
    const onUpdate = jest.fn();
    const { getByDisplayValue, getByTestId } = render(<SetInput {...props} editing canEdit onUpdate={onUpdate} />);
    fireEvent.changeText(getByDisplayValue('8'), '6');
    fireEvent.press(getByTestId('save-set-2'));
    expect(onUpdate).toHaveBeenCalledWith(6, null);
    expect(props.onComplete).not.toHaveBeenCalled();
  });

  it('saves a corrected weight in the display unit', () => {
    const onUpdate = jest.fn();
    const { getByDisplayValue, getByTestId } = render(<SetInput {...props} editing canEdit onUpdate={onUpdate} />);
    fireEvent.changeText(getByDisplayValue('80'), '82,5');
    fireEvent.press(getByTestId('save-set-2'));
    expect(onUpdate).toHaveBeenCalledWith(8, 82.5);
  });

  it('keeps the exact kg weight when only reps change on a set shown in lbs', () => {
    const onUpdate = jest.fn();
    const { getByDisplayValue, getByTestId } = render(
      <SetInput {...props} weightUnit="lbs" editing canEdit onUpdate={onUpdate} />
    );
    fireEvent.changeText(getByDisplayValue('8'), '6');
    fireEvent.press(getByTestId('save-set-2'));
    expect(onUpdate).toHaveBeenCalledWith(6, null);
  });

  it('opens a set logged in lbs and shown in kg (stored to 3 decimals) without an error', () => {
    const onCancelEdit = jest.fn();
    const { getByDisplayValue, getByTestId } = render(
      <SetInput {...props} set={{ ...logged, weight: 81.647 }} editing canEdit onCancelEdit={onCancelEdit} />
    );
    expect(getByDisplayValue('81.65')).toBeTruthy();
    fireEvent.press(getByTestId('save-set-2'));
    expect(onCancelEdit).toHaveBeenCalled();
  });

  it('starts from the logged values again when reopened', () => {
    const { rerender, queryByDisplayValue } = render(<SetInput {...props} editing canEdit />);
    expect(queryByDisplayValue('8')).toBeTruthy();
    rerender(<SetInput {...props} editing={false} canEdit />);
    rerender(<SetInput {...props} editing canEdit />);
    expect(queryByDisplayValue('8')).toBeTruthy();
  });

  it('closes without saving when nothing changed', () => {
    const onUpdate = jest.fn();
    const onCancelEdit = jest.fn();
    const { getByTestId } = render(
      <SetInput {...props} editing canEdit onUpdate={onUpdate} onCancelEdit={onCancelEdit} />
    );
    fireEvent.press(getByTestId('save-set-2'));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(onCancelEdit).toHaveBeenCalled();
  });

  it('blocks an emptied or invalid value instead of using last time', () => {
    const onUpdate = jest.fn();
    const { getByDisplayValue, getByTestId } = render(
      <SetInput {...props} previousSet={{ weight: 70, reps: 10 }} editing canEdit onUpdate={onUpdate} />
    );
    fireEvent.changeText(getByDisplayValue('8'), '');
    fireEvent.press(getByTestId('save-set-2'));
    expect(onUpdate).not.toHaveBeenCalled();
  });
});

describe('SetInput tap target', () => {
  it('gives the Log tick a full 44 pt square inside the row', () => {
    const { StyleSheet } = require('react-native');
    const { SetInput } = require('../SetInput');
    const { render: r } = require('@testing-library/react-native');
    const utils = r(
      <SetInput set={{ id: 'p1', setNumber: 1, reps: null, weight: null, completed: false, dbSynced: false }} weightUnit="kg" onComplete={() => {}} />
    );
    const style = StyleSheet.flatten(utils.getByTestId('log-set-1').props.style);
    expect(style).toMatchObject({ width: 44, height: 44, marginVertical: -6 });
  });
});

describe('SetInput field targets', () => {
  it('makes each input a full 44 pt tall to tap, around a 32 pt box', () => {
    const { StyleSheet } = require('react-native');
    const utils = render(
      <SetInput set={pendingSet} weightUnit="kg" onComplete={() => {}} />
    );
    const weight = utils.getByLabelText('Set 1 weight in kg');
    expect(StyleSheet.flatten(weight.props.style).height).toBe(44);
    expect(StyleSheet.flatten(utils.getByLabelText('Set 1 reps').props.style).height).toBe(44);
    // The visible box sits 6 pt inside, behind the field, and never takes the touch
    const box = utils.getByTestId('set-weight-box-1');
    expect(box.props.pointerEvents).toBe('none');
    expect(StyleSheet.flatten(box.props.style)).toMatchObject({ position: 'absolute', top: 6, bottom: 6 });
  });

  it('draws the error border on the visible box when a value is missing', () => {
    const { StyleSheet } = require('react-native');
    const utils = render(<SetInput set={pendingSet} weightUnit="kg" onComplete={jest.fn()} />);
    fireEvent.press(utils.getByTestId('log-set-1'));
    expect(StyleSheet.flatten(utils.getByTestId('set-weight-box-1').props.style).borderWidth).toBe(1.5);
    expect(StyleSheet.flatten(utils.getByLabelText('Set 1 weight in kg').props.style).borderWidth).toBeUndefined();
  });
});
