import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { WorkoutProgress } from '../WorkoutProgress';
import { SummaryHighlights, volumeChange, formatKg } from '../SummaryHighlights';
import { InlineHint } from '../InlineHint';

jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});

describe('WorkoutProgress', () => {
  it('reads "12 of 18 sets" and fills to match', () => {
    const utils = render(<WorkoutProgress done={12} total={18} />);
    expect(utils.getByText('12 of 18 sets')).toBeTruthy();
    expect(utils.getByTestId('workout-progress').props.accessibilityValue).toEqual({ min: 0, max: 18, now: 12, text: '12 of 18 sets' });
    expect(utils.getByTestId('workout-progress-fill')).toHaveStyle({ width: '66.66666666666666%' });
  });

  it('separates count and estimate visually but announces them together', () => {
    const ui = render(<WorkoutProgress done={3} total={12} minutes={20} />);
    expect(ui.getByText('3 of 12 sets')).toBeTruthy();
    expect(ui.getByText('~20 min left')).toBeTruthy();
    expect(ui.getByRole('progressbar').props.accessibilityValue.text).toBe('3 of 12 sets · ~20 min left');
  });

  it('shows a warm-up estimate without an empty progress track', () => {
    const ui = render(<WorkoutProgress done={0} total={0} minutes={2} />);
    expect(ui.getByText('~2 min left')).toBeTruthy();
    expect(ui.queryByRole('progressbar')).toBeNull();
  });

  it('is hidden when there are no working sets', () => {
    expect(render(<WorkoutProgress done={0} total={0} />).queryByTestId('workout-progress')).toBeNull();
  });
});

describe('SummaryHighlights', () => {
  const unitFor = () => 'kg' as const;

  it('lists each record and the volume against last time', () => {
    const utils = render(
      <SummaryHighlights
        records={[
          { exerciseId: 'bench', exerciseName: 'Bench Press', kind: 'weight', valueKg: 85 },
          { exerciseId: 'squat', exerciseName: 'Squat', kind: 'e1rm', valueKg: 143.33 },
        ]}
        comparison={{ currentKg: 5240, previousKg: 4760, deltaKg: 480, exercises: 3 }}
        unitFor={unitFor}
        unit="kg"
      />
    );
    expect(utils.getByText('2 new personal records')).toBeTruthy();
    expect(utils.getAllByTestId('summary-record')).toHaveLength(2);
    expect(utils.getByText('Bench Press')).toBeTruthy();
    expect(utils.getByText(/85 kg/)).toBeTruthy();
    expect(utils.getByText(/est\. 1RM 143\.5 kg/)).toBeTruthy();
    expect(utils.getByTestId('summary-volume')).toHaveTextContent('Volume 5,240 kg · Up 480 kg on last time');
  });

  it('shows nothing on a first workout with no records', () => {
    const utils = render(<SummaryHighlights records={[]} comparison={null} unitFor={unitFor} unit="kg" />);
    expect(utils.queryByTestId('summary-highlights')).toBeNull();
  });

  it('words a drop and no change plainly, in the display unit', () => {
    expect(volumeChange({ currentKg: 900, previousKg: 1000, deltaKg: -100, exercises: 1 }, 'kg')).toEqual({
      direction: 'down',
      text: 'Down 100 kg on last time',
    });
    // A rise that rounds to nothing is "same", so it isn't coloured as an achievement
    expect(volumeChange({ currentKg: 1000, previousKg: 1000, deltaKg: 0.2, exercises: 1 }, 'kg')).toEqual({
      direction: 'same',
      text: 'Same as last time',
    });
    // 100 kg shows as 220.5 lbs elsewhere in the app, so the whole number is 221
    expect(formatKg(100, 'lbs', 'whole')).toBe('221 lbs');
  });

  it('shows a weight record as entered, and an estimate to the half', () => {
    expect(formatKg(101.25, 'kg', 'tenth')).toBe('101.3 kg');
    expect(formatKg(143.33, 'kg', 'half')).toBe('143.5 kg');
    const utils = render(
      <SummaryHighlights
        records={[{ exerciseId: 'bench', exerciseName: 'Bench Press', kind: 'weight', valueKg: 101.25 }]}
        comparison={null}
        unitFor={unitFor}
        unit="kg"
      />
    );
    expect(utils.getByText(/101\.3 kg/)).toBeTruthy();
    expect(utils.getByText('New personal record')).toBeTruthy();
  });
});

describe('InlineHint', () => {
  it('shows the tip and dismisses it', () => {
    const onDismiss = jest.fn();
    const utils = render(<InlineHint text="Tap a logged set to correct it." onDismiss={onDismiss} />);
    expect(utils.getByText('Tap a logged set to correct it.')).toBeTruthy();
    fireEvent.press(utils.getByLabelText('Dismiss tip'));
    expect(onDismiss).toHaveBeenCalled();
  });
});
