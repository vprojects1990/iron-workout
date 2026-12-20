import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { LaunchTransition, useLaunchReady } from '../LaunchTransition';

const mockHide = jest.fn();
let mockPath = '/workout';
let mockThemeLoading = false;
let mockReduced = false;
jest.mock('expo-splash-screen', () => ({ hide: () => mockHide() }));
jest.mock('expo-router', () => ({ usePathname: () => mockPath }));
jest.mock('@/contexts/ThemeContext', () => ({
  useTheme: () => ({ colorScheme: 'dark', isLoading: mockThemeLoading }),
}));
jest.mock('react-native-reanimated', () => ({ useReducedMotion: () => mockReduced }));

function Home({ ready }: { ready: boolean }) {
  useLaunchReady(ready);
  return <Text>Dashboard</Text>;
}
const screen = (ready: boolean, skip = false) => (
  <LaunchTransition skip={skip}><Home ready={ready} /></LaunchTransition>
);
const advance = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

beforeEach(() => {
  jest.useFakeTimers();
  mockHide.mockClear();
  mockPath = '/workout';
  mockThemeLoading = false;
  mockReduced = false;
});
afterEach(() => jest.useRealTimers());

it('keeps the splash over redirect, theme and suggested lift loading, then releases only once', () => {
  mockPath = '/';
  mockThemeLoading = true;
  const ui = render(screen(false));
  fireEvent(ui.getByTestId('launch-logo', { includeHiddenElements: true }), 'load');
  advance(80);
  mockPath = '/workout';
  ui.rerender(screen(false));
  advance(80);
  mockThemeLoading = false;
  ui.rerender(screen(false));
  advance(80);
  expect(mockHide).not.toHaveBeenCalled();
  ui.rerender(screen(true));
  advance(80);
  expect(mockHide).toHaveBeenCalledTimes(1);
  advance(600);
  ui.rerender(screen(false));
  expect(ui.queryByTestId('launch-logo', { includeHiddenElements: true })).toBeNull();
  expect(mockHide).toHaveBeenCalledTimes(1);
});

it('does not animate when Reduce Motion is enabled', () => {
  mockReduced = true;
  const ui = render(screen(true));
  advance(80);
  expect(mockHide).toHaveBeenCalledTimes(1);
  expect(ui.queryByTestId('launch-logo', { includeHiddenElements: true })).toBeNull();
});

it('opens deep links without waiting for the home tab', () => {
  mockPath = '/workout/upper';
  const ui = render(screen(false));
  advance(80);
  expect(mockHide).toHaveBeenCalledTimes(1);
  expect(ui.queryByTestId('launch-logo', { includeHiddenElements: true })).toBeNull();
});

it('falls back to the live screen when startup stalls', () => {
  const ui = render(screen(false));
  advance(1600);
  advance(80);
  expect(mockHide).toHaveBeenCalledTimes(1);
  expect(ui.queryByTestId('launch-logo', { includeHiddenElements: true })).toBeNull();
});

it('never covers a previously revealed slow database fallback', () => {
  const ui = render(screen(false, true));
  advance(2000);
  expect(mockHide).not.toHaveBeenCalled();
  expect(ui.queryByTestId('launch-logo', { includeHiddenElements: true })).toBeNull();
});
