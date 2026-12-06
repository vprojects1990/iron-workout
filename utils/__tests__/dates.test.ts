import { calendarDaysBetween, formatLastPerformed, getGreeting, monthsBefore } from '@/utils/dates';

describe('calendarDaysBetween', () => {
  it('counts calendar days, not 24-hour periods', () => {
    expect(calendarDaysBetween(new Date(2026, 10, 27, 23, 0), new Date(2026, 10, 28, 1, 0))).toBe(1);
    expect(calendarDaysBetween(new Date(2026, 10, 26, 18, 0), new Date(2026, 10, 28, 12, 30))).toBe(2);
    expect(calendarDaysBetween(new Date(2026, 10, 28, 6, 0), new Date(2026, 10, 28, 22, 0))).toBe(0);
  });

  it('is unaffected by a DST change', () => {
    // Europe/US DST shifts happen around late March / October; whole days still round correctly
    expect(calendarDaysBetween(new Date(2026, 2, 28, 12), new Date(2026, 2, 30, 12))).toBe(2);
  });
});

describe('formatLastPerformed', () => {
  it('says Yesterday for last night', () => {
    const lastNight = new Date();
    lastNight.setDate(lastNight.getDate() - 1);
    lastNight.setHours(23, 0, 0, 0);
    expect(formatLastPerformed(lastNight)).toBe('Yesterday');
  });

  it('says Never with no date', () => {
    expect(formatLastPerformed(null)).toBe('Never');
  });
});

describe('getGreeting', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 6, h, m);
  it('says morning from 5:00 to 11:59', () => {
    expect(getGreeting(at(5))).toBe('Good morning');
    expect(getGreeting(at(11, 59))).toBe('Good morning');
  });
  it('says afternoon from 12:00 to 16:59', () => {
    expect(getGreeting(at(12))).toBe('Good afternoon');
    expect(getGreeting(at(16, 59))).toBe('Good afternoon');
  });
  it('says evening from 17:00 through the small hours', () => {
    expect(getGreeting(at(17))).toBe('Good evening');
    expect(getGreeting(at(0))).toBe('Good evening');
    expect(getGreeting(at(4, 59))).toBe('Good evening');
  });
});

describe('monthsBefore', () => {
  it('goes back whole calendar months, across a year boundary', () => {
    expect(monthsBefore(new Date(2026, 11, 6, 14, 0), 12)).toEqual(new Date(2025, 11, 6, 14, 0));
    expect(monthsBefore(new Date(2026, 1, 15), 3)).toEqual(new Date(2025, 10, 15));
  });

  it('rolls a month-end day over, the way Date does', () => {
    expect(monthsBefore(new Date(2026, 2, 31), 1)).toEqual(new Date(2026, 2, 3));
    expect(monthsBefore(new Date(2028, 1, 29), 12)).toEqual(new Date(2027, 2, 1));
  });
});
