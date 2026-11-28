import React from 'react';
import { render } from '@testing-library/react-native';
import { LineChart, chartRange } from '../LineChart';

jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return { Text, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});

const hidden = { includeHiddenElements: true };

describe('chartRange', () => {
  it('pads and rounds the bounds', () => {
    expect(chartRange([80, 100])).toEqual({ min: 77.5, max: 102.5 });
    expect(chartRange([60, 140])).toEqual({ min: 50, max: 150 });
  });

  it('copes with a flat line and no data', () => {
    const flat = chartRange([100, 100]);
    expect(flat.min).toBeLessThan(100);
    expect(flat.max).toBeGreaterThan(100);
    expect(chartRange([])).toEqual({ min: 0, max: 1 });
  });

  it('never goes below zero', () => {
    expect(chartRange([1, 3]).min).toBe(0);
  });
});

describe('LineChart', () => {
  const points = [
    { value: 80, label: '3 Nov' },
    { value: 85, label: '10 Nov', highlight: true },
    { value: 90, label: '17 Nov' },
  ];

  it('exposes one summary to VoiceOver and shows the first and last dates', () => {
    const { getByLabelText, getByText } = render(
      <LineChart points={points} formatValue={n => `${n}`} accessibilityLabel="Estimated 1RM, 80 to 90 kg" />
    );
    expect(getByLabelText('Estimated 1RM, 80 to 90 kg')).toBeTruthy();
    // Axis labels are hidden from VoiceOver (the summary covers them)
    expect(getByText('3 Nov', hidden)).toBeTruthy();
    expect(getByText('17 Nov', hidden)).toBeTruthy();
  });

  it('renders with one point or none without crashing', () => {
    const one = render(<LineChart points={[points[0]]} formatValue={n => `${n}`} accessibilityLabel="one" />);
    expect(one.getByText('3 Nov', hidden)).toBeTruthy();
    const none = render(<LineChart points={[]} formatValue={n => `${n}`} accessibilityLabel="none" />);
    expect(none.queryByText('3 Nov', hidden)).toBeNull();
  });
});
