import React from 'react';
import { AccessibilityInfo, Pressable, Text } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import { Toast, useToast, TOAST_MS, TOAST_SCREEN_READER_MS } from '../Toast';

jest.mock('@/components/Themed', () => {
  const { Text: T, View } = require('react-native');
  return { Text: T, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});

// A screen with a button that shows an Undo toast, like the workout screen
function Harness({ onUndo, message = 'Set 3 deleted' }: { onUndo: () => void; message?: string }) {
  const { toast, show, hide } = useToast();
  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => show(message, { label: 'Undo', onPress: onUndo })}>
        <Text>Delete</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => show('Second toast')}>
        <Text>Other</Text>
      </Pressable>
      <Toast toast={toast} onHide={hide} bottom={0} />
    </>
  );
}

const flush = () => act(async () => {});

describe('Toast', () => {
  let announce: jest.SpyInstance;
  let screenReader: jest.SpyInstance;

  beforeEach(() => {
    jest.useFakeTimers();
    announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
    screenReader = jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('shows the message with its action, and VoiceOver hears both', async () => {
    const utils = render(<Harness onUndo={jest.fn()} />);
    fireEvent.press(utils.getByText('Delete'));
    await flush();
    expect(utils.getByText('Set 3 deleted')).toBeTruthy();
    expect(utils.getByRole('button', { name: 'Undo, Set 3 deleted' })).toBeTruthy();
    expect(announce).toHaveBeenCalledWith('Set 3 deleted. Undo is available.');
  });

  it('runs the action once and hides, even if tapped twice', async () => {
    const onUndo = jest.fn();
    const utils = render(<Harness onUndo={onUndo} />);
    fireEvent.press(utils.getByText('Delete'));
    await flush();
    const undo = utils.getByRole('button', { name: /^Undo/ });
    fireEvent.press(undo);
    fireEvent.press(undo);
    expect(onUndo).toHaveBeenCalledTimes(1);
    expect(utils.queryByTestId('toast')).toBeNull();
  });

  it('hides itself after a few seconds without running the action', async () => {
    const onUndo = jest.fn();
    const utils = render(<Harness onUndo={onUndo} />);
    fireEvent.press(utils.getByText('Delete'));
    await flush();
    act(() => jest.advanceTimersByTime(TOAST_MS - 1));
    expect(utils.queryByTestId('toast')).not.toBeNull();
    act(() => jest.advanceTimersByTime(1));
    expect(utils.queryByTestId('toast')).toBeNull();
    expect(onUndo).not.toHaveBeenCalled();
  });

  it('stays up longer with VoiceOver on, so the action can be reached', async () => {
    screenReader.mockResolvedValue(true);
    const utils = render(<Harness onUndo={jest.fn()} />);
    fireEvent.press(utils.getByText('Delete'));
    await flush();
    act(() => jest.advanceTimersByTime(TOAST_MS));
    expect(utils.queryByTestId('toast')).not.toBeNull();
    act(() => jest.advanceTimersByTime(TOAST_SCREEN_READER_MS - TOAST_MS));
    expect(utils.queryByTestId('toast')).toBeNull();
  });

  it('falls back to the normal time if VoiceOver cannot be checked', async () => {
    screenReader.mockRejectedValue(new Error('unavailable'));
    const utils = render(<Harness onUndo={jest.fn()} />);
    fireEvent.press(utils.getByText('Delete'));
    await flush();
    act(() => jest.advanceTimersByTime(TOAST_MS));
    expect(utils.queryByTestId('toast')).toBeNull();
  });

  it('a new toast replaces the old one and restarts the timer', async () => {
    const utils = render(<Harness onUndo={jest.fn()} />);
    fireEvent.press(utils.getByText('Delete'));
    await flush();
    act(() => jest.advanceTimersByTime(TOAST_MS - 1000));
    fireEvent.press(utils.getByText('Other'));
    await flush();
    expect(utils.queryByText('Set 3 deleted')).toBeNull();
    act(() => jest.advanceTimersByTime(1000));
    // The first toast's timer must not hide the second
    expect(utils.getByText('Second toast')).toBeTruthy();
    expect(utils.queryByRole('button', { name: /^Undo/ })).toBeNull();
  });
});
