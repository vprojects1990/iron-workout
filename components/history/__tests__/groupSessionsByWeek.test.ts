import { groupSessionsByWeek, formatSessionDate } from '../groupSessionsByWeek';
import type { WorkoutHistoryItem } from '@/types';

const s = (id: string, y: number, m: number, d: number): WorkoutHistoryItem => ({
  id, templateName: id, completedAt: new Date(y, m, d, 19), durationSeconds: 3600, exerciseCount: 4, totalSets: 12, totalVolume: 0, prCount: 0,
});
const now = new Date(2026, 10, 28, 12); // Sat Nov 28 2026

describe('groupSessionsByWeek', () => {
  it('groups newest-first sessions under Mon–Sun week headers', () => {
    const rows = groupSessionsByWeek(
      [s('fri', 2026, 10, 27), s('mon', 2026, 10, 23), s('lastfri', 2026, 10, 20), s('old', 2026, 10, 10)],
      now
    );
    const headers = rows.filter(r => r.type === 'header');
    expect(headers.map(h => h.type === 'header' && h.title)).toEqual(['This Week', 'Last Week', 'Week of Nov 9']);
    expect(headers.map(h => h.type === 'header' && h.count)).toEqual([2, 1, 1]);
    expect(rows).toHaveLength(7);
  });

  it('lists each week Monday to Sunday, with weeks still newest first', () => {
    const rows = groupSessionsByWeek(
      [s('tue', 2026, 10, 24), s('mon', 2026, 10, 23), s('lastsat', 2026, 10, 21), s('lastwed', 2026, 10, 18), s('oldfri', 2026, 10, 13), s('oldmon', 2026, 10, 9)],
      now
    );
    expect(rows.map(r => (r.type === 'header' ? r.title : r.item.id))).toEqual([
      'This Week', 'mon', 'tue', 'Last Week', 'lastwed', 'lastsat', 'Week of Nov 9', 'oldmon', 'oldfri',
    ]);
  });

  it('keeps two sessions on the same day in time order', () => {
    const late = { ...s('evening', 2026, 10, 23), completedAt: new Date(2026, 10, 23, 19) };
    const early = { ...s('morning', 2026, 10, 23), completedAt: new Date(2026, 10, 23, 7) };
    const rows = groupSessionsByWeek([late, early], now);
    expect(rows.filter(r => r.type === 'session').map(r => r.type === 'session' && r.item.id)).toEqual(['morning', 'evening']);
  });

  it('puts a Sunday session in the week that started the Monday before', () => {
    const rows = groupSessionsByWeek([s('sun', 2026, 10, 22)], now);
    expect(rows[0]).toMatchObject({ type: 'header', title: 'Last Week' });
  });

  it('returns nothing for no sessions', () => {
    expect(groupSessionsByWeek([], now)).toEqual([]);
  });
});

describe('formatSessionDate', () => {
  it('uses relative words within a week and dates after', () => {
    expect(formatSessionDate(new Date(2026, 10, 28, 7), now)).toBe('Today');
    expect(formatSessionDate(new Date(2026, 10, 27, 23), now)).toBe('Yesterday');
    expect(formatSessionDate(new Date(2026, 10, 24, 19), now)).toBe('Tuesday');
    expect(formatSessionDate(new Date(2026, 10, 20, 19), now)).toBe('Fri, Nov 20');
  });
});
