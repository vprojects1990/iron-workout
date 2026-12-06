import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { LineChart, chartRange, nearestIndex } from '../LineChart';

// Capture the gesture callbacks so a test can play a tap or drag at a given x
const mockHandlers: Record<string, (e: { x: number }) => void> = {};
jest.mock('react-native-gesture-handler', () => {
  const make = (kind: string) => {
    const g: Record<string, unknown> = {};
    for (const m of ['runOnJS', 'activeOffsetX', 'failOffsetY', 'enabled', 'maxDistance', 'maxDuration']) g[m] = () => g;
    for (const m of ['onBegin', 'onStart', 'onUpdate', 'onEnd']) {
      g[m] = (cb: (e: { x: number }) => void) => {
        mockHandlers[`${kind}.${m}`] = cb;
        return g;
      };
    }
    return g;
  };
  return {
    Gesture: { Pan: () => make('pan'), Tap: () => make('tap'), Race: (...g: unknown[]) => ({ race: g }) },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  };
});

jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  // Each colour is its token name, so a test can tell the dots apart
  return { Text, useColors: () => new Proxy({}, { get: (_: unknown, key: string) => String(key) }) };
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

  it('dots personal records only, even with hundreds of sessions', () => {
    const { Circle } = jest.requireActual('react-native-svg');
    const many = Array.from({ length: 300 }, (_, i) => ({ value: 60 + (i % 10), label: `${i}`, highlight: i === 150 || i === 280 }));
    const utils = render(<LineChart points={many} formatValue={n => `${n}`} accessibilityLabel="chart" />);
    fireEvent(utils.getByTestId('line-chart-plot', hidden), 'layout', { nativeEvent: { layout: { width: 300, height: 160 } } });
    const fills = utils.UNSAFE_getAllByType(Circle).map((c: { props: { fill: string } }) => c.props.fill);
    expect(fills).toEqual(['prBadge', 'prBadge']);
  });

  it('renders with one point or none without crashing', () => {
    const one = render(<LineChart points={[points[0]]} formatValue={n => `${n}`} accessibilityLabel="one" />);
    expect(one.getByText('3 Nov', hidden)).toBeTruthy();
    const none = render(<LineChart points={[]} formatValue={n => `${n}`} accessibilityLabel="none" />);
    expect(none.queryByText('3 Nov', hidden)).toBeNull();
  });
});

describe('nearestIndex', () => {
  it('maps a touch to the nearest point, clamped to the ends', () => {
    // 5 points across 208 px: x = 4, 54, 104, 154, 204
    expect(nearestIndex(4, 208, 5)).toBe(0);
    expect(nearestIndex(100, 208, 5)).toBe(2);
    expect(nearestIndex(80, 208, 5)).toBe(2);
    expect(nearestIndex(-50, 208, 5)).toBe(0);
    expect(nearestIndex(999, 208, 5)).toBe(4);
  });

  it('copes with one point or no width', () => {
    expect(nearestIndex(50, 208, 1)).toBe(0);
    expect(nearestIndex(50, 0, 5)).toBe(0);
  });
});

describe('LineChart scrubbing', () => {
  const pts = [
    { value: 80, label: '3 Nov' },
    { value: 85, label: '10 Nov', highlight: true },
    { value: 90, label: '17 Nov' },
  ];
  const layout = (utils: ReturnType<typeof render>) =>
    fireEvent(utils.getByTestId('line-chart-plot', hidden), 'layout', { nativeEvent: { layout: { width: 208 } } });

  beforeEach(() => {
    for (const k of Object.keys(mockHandlers)) delete mockHandlers[k];
  });

  it('a tap or drag reports the nearest point, once per change', () => {
    const onSelect = jest.fn();
    const utils = render(
      <LineChart points={pts} formatValue={n => `${n}`} accessibilityLabel="chart" selectedIndex={2} onSelect={onSelect} />
    );
    layout(utils);
    mockHandlers['tap.onEnd']!({ x: 10 });
    expect(onSelect).toHaveBeenLastCalledWith(0, 'touch');
    mockHandlers['pan.onUpdate']!({ x: 100 });
    mockHandlers['pan.onUpdate']!({ x: 110 });
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenLastCalledWith(1, 'touch');
  });

  it('a tap on the point already shown reports nothing', () => {
    const onSelect = jest.fn();
    const utils = render(
      <LineChart points={pts} formatValue={n => `${n}`} accessibilityLabel="chart" selectedIndex={2} onSelect={onSelect} />
    );
    layout(utils);
    mockHandlers['tap.onEnd']!({ x: 200 });
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('VoiceOver swipes step through the points', () => {
    const onSelect = jest.fn();
    const utils = render(
      <LineChart points={pts} formatValue={n => `${n}`} accessibilityLabel="chart" selectedIndex={1} onSelect={onSelect} selectedDescription="85 kg" />
    );
    const chart = utils.getByLabelText('chart');
    expect(chart.props.accessibilityRole).toBe('adjustable');
    expect(chart.props.accessibilityValue).toEqual({ text: '85 kg' });
    fireEvent(chart, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onSelect).toHaveBeenLastCalledWith(2, 'accessibility');
    // Steps from the last reported point, even before the parent re-renders; stops at the end
    fireEvent(chart, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(onSelect).toHaveBeenCalledTimes(1);
    fireEvent(chart, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    fireEvent(chart, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onSelect).toHaveBeenLastCalledWith(0, 'accessibility');
    fireEvent(chart, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(onSelect).toHaveBeenCalledTimes(3);
  });

  it('stays a static image without onSelect', () => {
    const utils = render(<LineChart points={pts} formatValue={n => `${n}`} accessibilityLabel="chart" />);
    expect(utils.getByLabelText('chart').props.accessibilityRole).toBe('image');
    expect(utils.getByLabelText('chart').props.accessibilityActions).toBeUndefined();
  });
});

