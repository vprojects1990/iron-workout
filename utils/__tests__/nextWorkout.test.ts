import { restDayPreview, findNextWorkout, formatNextWorkout, mondayIndex, nextWorkoutForToday, stripDayPrefix, type ScheduledTemplate } from '../nextWorkout';

// 2026-12-01 is a Tuesday
const on = (isoDay: string) => new Date(`${isoDay}T18:00:00`);
const TUE = on('2026-12-01');
const MON = on('2026-11-30');
const FRI = on('2026-12-04');
const WED = on('2026-12-02');

const t = (id: string, dayOfWeek: number | null, name: string, splitId: string | null = 'ul', orderIndex = 0): ScheduledTemplate => ({
  id, splitId, name, dayOfWeek, orderIndex,
});

// 4-day Upper/Lower: Mon, Tue, Thu, Fri
const split = [
  t('mon', 0, 'Monday - Upper'),
  t('tue', 1, 'Tuesday - Lower'),
  t('thu', 3, 'Thursday - Upper'),
  t('fri', 4, 'Friday - Lower'),
];

describe('mondayIndex', () => {
  it('numbers Monday 0 and Sunday 6', () => {
    expect(mondayIndex(MON)).toBe(0);
    expect(mondayIndex(on('2026-12-06'))).toBe(6);
  });
});

describe('findNextWorkout on a 4-day split', () => {
  it('Tuesday → Thursday, with Wednesday as a rest day', () => {
    const next = findNextWorkout(split, 'tue', TUE);
    expect(next).toEqual({ id: 'thu', name: 'Upper', dayOfWeek: 3, daysAway: 2, restDays: [2] });
    expect(formatNextWorkout(next!)).toEqual({ next: 'Next: Upper, Thursday', rest: 'Wednesday is a rest day. Take it easy.' });
  });

  it('Friday → Monday across the weekend', () => {
    const next = findNextWorkout(split, 'fri', FRI)!;
    expect(next.dayOfWeek).toBe(0);
    expect(next.restDays).toEqual([5, 6]);
    expect(formatNextWorkout(next).rest).toBe('Rest days: Saturday and Sunday. Take it easy.');
  });

  it('Monday → tomorrow, with no rest line', () => {
    expect(formatNextWorkout(findNextWorkout(split, 'mon', MON)!)).toEqual({ next: 'Next: Lower, tomorrow', rest: null });
  });

  it('finishing on an off day still finds the next scheduled one', () => {
    expect(findNextWorkout(split, 'tue', WED)?.dayOfWeek).toBe(3);
  });
});

describe('findNextWorkout edges', () => {
  it('a one-day plan points at the same day next week', () => {
    const next = findNextWorkout([t('tue', 1, 'Full Body')], 'tue', TUE)!;
    expect(next.daysAway).toBe(7);
    expect(formatNextWorkout(next)).toEqual({
      next: 'Next: Full Body, next Tuesday',
      rest: 'Rest until next Tuesday. Take it easy.',
    });
  });

  it('lists up to three rest days', () => {
    const next = findNextWorkout([t('mon', 0, 'A'), t('fri', 4, 'B')], 'mon', MON)!;
    expect(formatNextWorkout(next).rest).toBe('Rest days: Tuesday, Wednesday and Thursday. Take it easy.');
  });

  it('stays within the finished template’s split', () => {
    const other = t('other-wed', 2, 'Cardio', 'cardio');
    expect(findNextWorkout([...split, other], 'tue', TUE)?.name).toBe('Upper');
  });

  it('uses the one scheduled plan when the finished workout has no split', () => {
    const templates = [...split, t('solo', null, 'Arms', null)];
    expect(findNextWorkout(templates, 'solo', TUE)?.dayOfWeek).toBe(3);
    expect(findNextWorkout(split, null, TUE)?.dayOfWeek).toBe(3);
  });

  it('uses the one scheduled plan when the split has no weekdays', () => {
    const templates = [t('a', null, 'A', 'nodays'), t('b', 4, 'B', 'other')];
    expect(findNextWorkout(templates, 'a', TUE)?.name).toBe('B');
  });

  it('says nothing for an empty workout when several splits have weekdays', () => {
    const templates = [...split, t('old', 2, 'Old Push', 'old-split')];
    expect(findNextWorkout(templates, null, TUE)).toBeNull();
  });

  it('counts a workout finished after midnight as the evening before', () => {
    const lateMonday = new Date('2026-12-01T00:30:00'); // Tuesday 00:30
    expect(findNextWorkout(split, 'mon', lateMonday)).toMatchObject({ dayOfWeek: 1, daysAway: 1 });
  });

  it('never suggests the workout just done, unless it is the only one', () => {
    // Thursday's workout done early on Wednesday: next is Friday, not "Thursday, tomorrow"
    expect(findNextWorkout(split, 'thu', WED)?.dayOfWeek).toBe(4);
  });

  it('picks the lowest order when two templates share a day', () => {
    const templates = [t('x', 3, 'Second', 'ul', 2), t('y', 3, 'First', 'ul', 1)];
    expect(findNextWorkout(templates, null, TUE)?.name).toBe('First');
  });

  it('returns null when nothing is scheduled', () => {
    expect(findNextWorkout([t('a', null, 'A')], 'a', TUE)).toBeNull();
    expect(findNextWorkout([], null, TUE)).toBeNull();
  });
});

describe('stripDayPrefix', () => {
  it('removes the wizard’s day prefix only', () => {
    expect(stripDayPrefix('Thursday - Lower')).toBe('Lower');
    expect(stripDayPrefix('Push Day')).toBe('Push Day');
    expect(stripDayPrefix('Monday')).toBe('Monday');
  });
});

describe('nextWorkoutForToday (Workout tab)', () => {
  it('after Tuesday’s workout: Thursday next, Wednesday off', () => {
    const sessions = [{ templateId: 'tue', completedAt: TUE }];
    expect(nextWorkoutForToday(sessions, split, TUE)).toEqual({
      next: 'Next: Upper, Thursday',
      rest: 'Wednesday is a rest day. Take it easy.',
    });
  });

  it('uses the most recently finished of today’s sessions', () => {
    const sessions = [
      { templateId: 'tue', completedAt: new Date('2026-12-01T19:00:00') },
      { templateId: null, completedAt: new Date('2026-12-01T08:00:00') },
    ];
    expect(nextWorkoutForToday(sessions, split, new Date('2026-12-01T20:00:00'))?.next).toBe('Next: Upper, Thursday');
  });

  it('shows no note today for a session that finished after midnight', () => {
    // Monday's workout finished at 01:30 Tuesday: "Next: Lower, tomorrow" would be wrong all Tuesday
    const sessions = [{ templateId: 'mon', completedAt: new Date('2026-12-01T01:30:00') }];
    expect(nextWorkoutForToday(sessions, split, new Date('2026-12-01T09:00:00'))).toBeNull();
  });

  it('an empty workout with one split still finds Thursday', () => {
    expect(nextWorkoutForToday([{ templateId: null, completedAt: TUE }], split, TUE)?.next).toBe('Next: Upper, Thursday');
  });

  it('is null with no finished session', () => {
    expect(nextWorkoutForToday([], split, TUE)).toBeNull();
    expect(nextWorkoutForToday([{ templateId: 'tue', completedAt: null }], split, TUE)).toBeNull();
  });
});

describe('rest day preview', () => {
  it('wraps Sunday to Monday and preserves today’s scheduled workout', () => {
    expect(restDayPreview(split, 6)).toMatchObject({ id: 'mon', daysAway: 1 });
    expect(restDayPreview(split, 5)).toMatchObject({ id: 'mon', daysAway: 2 });
    expect(restDayPreview(split, 0)).toBeNull();
  });

  it('does not guess when plans conflict or have no schedule', () => {
    expect(restDayPreview([...split, t('other', 1, 'Other', 'x')], 6)).toBeNull();
    expect(restDayPreview([t('free', null, 'Free')], 6)).toBeNull();
  });
});
