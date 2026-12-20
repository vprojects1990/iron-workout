import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { BarChart } from 'react-native-gifted-charts';
import { ChartCard, DayBarChart, ProgressRow, WeeklyBarChart, progressSummary } from '../InsightCharts';

jest.mock('react-native-gifted-charts', () => ({ BarChart: jest.fn(() => null) }));
const barChart = BarChart as unknown as jest.Mock;
const layout = (utils: ReturnType<typeof render>, width: number) =>
  fireEvent(utils.getByTestId('bar-chart'), 'layout', { nativeEvent: { layout: { width } } });
const lastProps = () => barChart.mock.calls[barChart.mock.calls.length - 1]![0];
beforeEach(() => barChart.mockClear());
jest.mock('@/components/Themed', () => {
  const { Text } = require('react-native');
  return { Text, useColors: () => new Proxy({}, { get: (_, key) => String(key) }) };
});

describe('ChartCard', () => {
  it('leads with a heading label and the headline number, and reads a summary instead of the bars', () => {
    const utils = render(
      <ChartCard
        label="Workout time"
        value="58m"
        caption="avg across 6 workouts"
        accessibilityLabel="Workout time: average 58 minutes"
        footnote="1 workout over 3h left out"
      >
        <></>
      </ChartCard>
    );
    expect(utils.getByRole('header', { name: 'Workout time' })).toBeTruthy();
    expect(utils.getByText('58m')).toBeTruthy();
    expect(utils.getByText('avg across 6 workouts')).toBeTruthy();
    expect(utils.getByLabelText('Workout time: average 58 minutes')).toBeTruthy();
    expect(utils.getByText('1 workout over 3h left out')).toBeTruthy();
  });
});

describe('progressSummary', () => {
  it('says all up, or lists each count, and flags stalls', () => {
    expect(progressSummary({ progressed: 2, held: 0, stalled: 0 })).toEqual({ text: '2 of 2 up', tone: 'success' });
    expect(progressSummary({ progressed: 1, held: 1, stalled: 0 })).toEqual({ text: '1 up · 1 hold', tone: 'neutral' });
    expect(progressSummary({ progressed: 0, held: 1, stalled: 1 })).toEqual({ text: '1 hold · 1 stalled', tone: 'warning' });
  });
});

describe('ProgressRow', () => {
  it('shows its summary, reads its counts and opens its lifts', () => {
    const onPress = jest.fn();
    const utils = render(<ProgressRow label="Legs" progressed={2} held={1} stalled={1} onPress={onPress} />);
    expect(utils.getByText('2 up · 1 hold · 1 stalled')).toBeTruthy();
    fireEvent.press(utils.getByRole('button', { name: 'Legs: 2 progressing, 1 holding, 1 stalled' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('DayBarChart', () => {
  const bars = (n: number, value = 55) => Array.from({ length: n }, (_, i) => ({ label: `D${i}`, value, valueLabel: `${value}m` }));

  it('draws a dashed average line behind the bars and says what it is', () => {
    const utils = render(<DayBarChart bars={bars(3)} average={55} averageLabel="Average 55m" />);
    layout(utils, 320);
    expect(lastProps().referenceLine1Config).toMatchObject({ type: 'dashed', zIndex: -1 });
    expect(utils.getByText('Average 55m')).toBeTruthy();
  });

  it('puts a value inside a bar only when it fits, otherwise above it', () => {
    const utils = render(<DayBarChart bars={[{ label: 'A', value: 60, valueLabel: '60m' }, { label: 'B', value: 2, valueLabel: '2m' }]} />);
    layout(utils, 320);
    const [tall, short] = lastProps().data;
    expect(tall.topLabelContainerStyle.transform).toEqual([{ translateY: 20 }]);
    expect(short.topLabelContainerStyle.transform).toBeUndefined();
  });

  it('scrolls only when the bars don’t fit the width', () => {
    const wide = render(<DayBarChart bars={bars(4)} />);
    layout(wide, 320);
    expect(lastProps().disableScroll).toBe(true);
    const narrow = render(<DayBarChart bars={bars(8)} />);
    layout(narrow, 256);
    expect(lastProps().disableScroll).toBe(false);
  });
});

describe('WeeklyBarChart', () => {
  it('shows exact weekly counts, highlights the goal and keys the plan line', () => {
    const utils = render(<WeeklyBarChart plan={4} weeks={[{ value: 3, label: '2 Nov' }, { value: 4 }, { value: 2, label: 'This week so far', alignEnd: true }]} />);
    layout(utils, 320);
    const data = lastProps().data;
    expect(data.every((d: { barStyle?: unknown }) => d.barStyle === undefined)).toBe(true);
    expect(data[1].labelComponent).toBeUndefined();
    expect(data[1].frontColor).toBe('success');
    expect(data[0].frontColor).toBe('chartBar');
    expect(render(data[1].topLabelComponent()).getByText('4')).toBeTruthy();
    expect(utils.getByText('Plan: 4 workouts a week')).toBeTruthy();
  });
});

describe('ChartCard empty', () => {
  it('shows and reads the empty message instead of the chart', () => {
    const utils = render(
      <ChartCard label="Volume" empty="No sets logged in this range." accessibilityLabel="Volume per workout: ">
        <></>
      </ChartCard>
    );
    expect(utils.getByText('No sets logged in this range.')).toBeTruthy();
    expect(utils.getByLabelText('Volume: No sets logged in this range.')).toBeTruthy();
  });
});
