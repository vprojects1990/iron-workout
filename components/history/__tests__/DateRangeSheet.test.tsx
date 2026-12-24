import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { DateRangeSheet } from '../DateRangeSheet';

jest.mock('@react-native-community/datetimepicker', () => {
  const { Pressable, Text } = require('react-native');
  // Pressing the fake picker picks 1 Mar 2025 (From) or 31 Mar 2025 (To)
  return ({ accessibilityLabel, onChange }: { accessibilityLabel: string; onChange: (e: unknown, d?: Date) => void }) => (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      onPress={() => onChange({}, accessibilityLabel === 'From date' ? new Date(2025, 2, 1) : new Date(2025, 2, 31))}
    >
      <Text>{accessibilityLabel}</Text>
    </Pressable>
  );
});
jest.mock('@/utils/haptics', () => ({ haptics: { selection: jest.fn() } }));
jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});

const setup = (range: React.ComponentProps<typeof DateRangeSheet>['range'] = null) => {
  const onApply = jest.fn();
  const utils = render(
    <DateRangeSheet visible range={range} earliest={new Date(2024, 6, 16)} onClose={jest.fn()} onApply={onApply} />
  );
  return { ...utils, onApply };
};

describe('DateRangeSheet', () => {
  it('applies a preset straight away, and All time as no range', () => {
    const { getByText, onApply } = setup();
    fireEvent.press(getByText('Last 3 months'));
    expect(onApply).toHaveBeenLastCalledWith({ kind: 'preset', preset: '3m' });
    fireEvent.press(getByText('All time'));
    expect(onApply).toHaveBeenLastCalledWith(null);
  });

  it('a custom range shows From and To, and applies with Done', () => {
    const { getByText, getByLabelText, queryByText, onApply } = setup();
    expect(queryByText('Done')).toBeNull();
    fireEvent.press(getByText('Custom range'));
    fireEvent.press(getByLabelText('From date'));
    fireEvent.press(getByLabelText('To date'));
    fireEvent.press(getByText('Done'));
    expect(onApply).toHaveBeenCalledTimes(1);
    const r = onApply.mock.calls[0][0];
    expect(r.kind).toBe('custom');
    expect(r.from).toEqual(new Date(2025, 2, 1));
    expect(r.to).toEqual(new Date(2025, 2, 31));
  });

  it('opens on the custom range in use', () => {
    const { getByText, getByLabelText } = setup({ kind: 'custom', from: new Date(2025, 0, 1), to: new Date(2025, 0, 31) });
    expect(getByLabelText('From date')).toBeTruthy();
    expect(getByText('Done')).toBeTruthy();
  });

  it('reopening after cancelling a custom range starts from the range in use', () => {
    const props = { range: null, earliest: new Date(2024, 6, 16), onClose: jest.fn(), onApply: jest.fn() };
    const utils = render(<DateRangeSheet visible {...props} />);
    fireEvent.press(utils.getByText('Custom range'));
    expect(utils.getByText('Done')).toBeTruthy();
    utils.rerender(<DateRangeSheet visible={false} {...props} />);
    utils.rerender(<DateRangeSheet visible {...props} />);
    expect(utils.queryByText('Done')).toBeNull();
  });

  it('a refetch while open keeps the dates being picked', () => {
    const props = { range: null, onClose: jest.fn(), onApply: jest.fn() };
    const utils = render(<DateRangeSheet visible earliest={new Date(2024, 6, 16)} {...props} />);
    fireEvent.press(utils.getByText('Custom range'));
    utils.rerender(<DateRangeSheet visible earliest={new Date(2024, 6, 16)} {...props} />);
    expect(utils.getByText('Done')).toBeTruthy();
  });
});


it('marks multiple sessions on a local day and filters across a year boundary', () => {
  const onApply = jest.fn();
  const from = new Date(2026, 0, 1);
  const day = new Date(2025, 11, 31);
  const ui = render(
    <DateRangeSheet visible dates={[day, new Date(2025, 11, 31, 23, 59)]}
      range={{ kind: 'custom', from, to: from }} earliest={day} onClose={jest.fn()} onApply={onApply} />
  );
  fireEvent.press(ui.getByLabelText('Previous month'));
  fireEvent.press(ui.getByLabelText('December 30, 2025, 0 workouts'));
  expect(onApply).not.toHaveBeenCalled();
  fireEvent.press(ui.getByLabelText('December 31, 2025, 2 workouts'));
  expect(onApply).toHaveBeenCalledWith({ kind: 'custom', from: day, to: day });
});
