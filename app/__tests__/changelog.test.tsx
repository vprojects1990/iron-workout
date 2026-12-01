import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import ChangeLogScreen, { formatReleaseDate, type ChangeVersion } from '../changelog';
import generated from '@/constants/changelog.generated.json';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ back: mockBack }) }));
jest.mock('expo-constants', () => ({ expoConfig: { version: '9.9.9' } }));
jest.mock('@/components/Themed', () => {
  const { Text, View } = require('react-native');
  return { Text, View, useColors: () => new Proxy({}, { get: () => '#000000' }) };
});
jest.mock('@/components/ui', () => {
  const { Pressable, Text } = require('react-native');
  return {
    SheetHeader: ({ title, right }: any) => (
      <Pressable onPress={right.onPress} accessibilityRole="button" accessibilityLabel={right.label}>
        <Text>{title}</Text>
      </Pressable>
    ),
  };
});

const versions: ChangeVersion[] = [
  {
    version: '1.12.0',
    date: '2026-12-01',
    groups: [
      { title: 'Added', items: [{ text: 'Swipe a set to delete it', sub: ['Logged sets too'] }] },
      { title: 'Fixed', items: [{ text: 'A fix', sub: [] }] },
    ],
  },
  { version: '1.11.0', date: '2026-11-29', groups: [{ title: 'Changed', items: [{ text: 'Inline rest timer', sub: [] }] }] },
];

describe('ChangeLogScreen', () => {
  it('lists versions newest first with their changes', () => {
    const { getAllByRole, getByText } = render(<ChangeLogScreen versions={versions} installedVersion="1.11.0" />);
    const headers = getAllByRole('header').map(h => h.props.accessibilityLabel);
    expect(headers[0]).toMatch(/^Version 1\.12\.0/);
    expect(headers[1]).toMatch(/^Version 1\.11\.0.*installed$/);
    expect(getByText('Swipe a set to delete it')).toBeTruthy();
    expect(getByText('Logged sets too')).toBeTruthy();
    expect(getByText('ADDED')).toBeTruthy();
    expect(getByText('FIXED')).toBeTruthy();
  });

  it('marks only the installed version', () => {
    const { getAllByTestId } = render(<ChangeLogScreen versions={versions} installedVersion="1.12.0" />);
    expect(getAllByTestId('installed-tag')).toHaveLength(1);
  });

  it('closes with Done', () => {
    const { getByLabelText } = render(<ChangeLogScreen versions={versions} />);
    fireEvent.press(getByLabelText('Done'));
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows the generated list by default', () => {
    const { getAllByRole } = render(<ChangeLogScreen />);
    expect(getAllByRole('header')[0].props.accessibilityLabel).toContain(`Version ${(generated as ChangeVersion[])[0].version}`);
  });
});

describe('formatReleaseDate', () => {
  it('reads the date as a local day', () => {
    expect(formatReleaseDate('2026-11-29')).toBe('29 Nov 2026');
    expect(formatReleaseDate(null)).toBeNull();
    expect(formatReleaseDate('soon')).toBeNull();
  });
});
