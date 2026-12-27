import { deriveTodayState, formatElapsed, liftsMatchHero } from '../deriveTodayState';
import type { TemplateWithDetails } from '@/hooks/useWorkoutTemplates';

const t = (id: string, name: string): TemplateWithDetails =>
  ({ id, name, exerciseCount: 4, dayOfWeek: 0, lastPerformed: null } as unknown as TemplateWithDetails);

const upperA = t('ua', 'Upper A');
const lowerA = t('la', 'Lower A');
const now = new Date(2026, 10, 28, 12, 0);

describe('deriveTodayState', () => {
  it('prefers resuming an in-progress workout over everything', () => {
    const r = deriveTodayState({
      active: { templateName: 'Upper A', templateId: 'ua', startedAt: new Date(2026, 10, 28, 11, 37), loggedSets: 5, totalSets: 12 },
      templates: [upperA],
      workedOutToday: true,
      suggestion: { template: lowerA, reason: 'Scheduled for today' },
      now,
    });
    expect(r).toEqual({ kind: 'resume', completion: 5 / 12, name: 'Upper A', templateId: 'ua', detail: 'In progress · 23 min · 5 of 12 sets logged' });
  });

  it('omits the set count when the restored workout has no sets', () => {
    const r = deriveTodayState({
      active: { templateName: 'Empty Workout', templateId: null, startedAt: new Date(2026, 10, 28, 11, 50), loggedSets: 0, totalSets: 0 },
      templates: [], workedOutToday: false, suggestion: null, now,
    });
    expect(r).toMatchObject({ kind: 'resume', templateId: null, detail: 'In progress · 10 min' });
  });

  it('asks for setup when there are no templates', () => {
    expect(deriveTodayState({ active: null, templates: [], workedOutToday: false, suggestion: null })).toEqual({ kind: 'setup' });
  });

  it('shows done once a workout is logged today', () => {
    expect(deriveTodayState({ active: null, templates: [upperA], workedOutToday: true, suggestion: null })).toEqual({ kind: 'done', next: null });
  });

  it('carries the next workout into the done state', () => {
    const next = { next: 'Next: Upper, Thursday', rest: 'Wednesday is a rest day. Take it easy.' };
    expect(deriveTodayState({ active: null, templates: [upperA], workedOutToday: true, suggestion: null, nextWorkout: next })).toEqual({ kind: 'done', next });
  });

  it('starts the suggestion with its reason', () => {
    const r = deriveTodayState({ active: null, templates: [upperA, lowerA], workedOutToday: false, suggestion: { template: lowerA, reason: 'Scheduled for today' } });
    expect(r).toMatchObject({ kind: 'start', template: lowerA, context: 'Scheduled for today', detail: '4 exercises' });
  });

  it('says how big the workout is before you start: sets and time from recent sessions', () => {
    const estimateFor = jest.fn((id: string) => (id === 'la' ? { sets: 18, minutes: 55 } : null));
    const r = deriveTodayState({ active: null, templates: [upperA, lowerA], workedOutToday: false, suggestion: { template: lowerA, reason: 'Scheduled for today' }, estimateFor });
    expect(r).toMatchObject({ context: 'Scheduled for today', detail: '4 exercises · 18 sets · about 55 min' });
    // Only the workout on the card is looked up
    expect(estimateFor).toHaveBeenCalledTimes(1);
  });

  it('shows just the exercise count for a workout never done', () => {
    const r = deriveTodayState({ active: null, templates: [upperA], workedOutToday: false, suggestion: null, estimateFor: () => ({ sets: null, minutes: null }) });
    expect(r).toMatchObject({ detail: '4 exercises' });
  });

  it('falls back to the first template when no suggestion is available', () => {
    const r = deriveTodayState({ active: null, templates: [upperA, lowerA], workedOutToday: false, suggestion: null });
    expect(r).toMatchObject({ kind: 'start', template: upperA });
  });
});

describe('formatElapsed', () => {
  it('formats minutes, hours and days', () => {
    expect(formatElapsed(new Date(2026, 10, 28, 11, 55), now)).toBe('5 min');
    expect(formatElapsed(new Date(2026, 10, 28, 9, 30), now)).toBe('2 h 30 min');
    expect(formatElapsed(new Date(2026, 10, 26, 12, 0), now)).toBe('2 d');
  });
});

describe('liftsMatchHero', () => {
  it('matches the workout in progress, but never an empty one', () => {
    expect(liftsMatchHero({ kind: 'resume', name: 'Upper A', templateId: 'ua', detail: '' }, 'ua')).toBe(true);
    expect(liftsMatchHero({ kind: 'resume', name: 'Upper A', templateId: 'ua', detail: '' }, 'la')).toBe(false);
    expect(liftsMatchHero({ kind: 'resume', name: 'Workout', templateId: null, detail: '' }, 'la')).toBe(false);
  });

  it('matches the workout about to start', () => {
    expect(liftsMatchHero({ kind: 'start', template: upperA, detail: '' }, 'ua')).toBe(true);
    expect(liftsMatchHero({ kind: 'start', template: upperA, detail: '' }, 'la')).toBe(false);
  });

  it('once today is logged, only when the card names the next workout', () => {
    expect(liftsMatchHero({ kind: 'done', next: { next: 'Next: Lower A, Friday', rest: null } }, 'la')).toBe(true);
    expect(liftsMatchHero({ kind: 'done', next: null }, 'la')).toBe(false);
  });

  it('never on setup, or without a next-up workout', () => {
    expect(liftsMatchHero({ kind: 'setup' }, 'ua')).toBe(false);
    expect(liftsMatchHero({ kind: 'start', template: upperA, detail: '' }, null)).toBe(false);
  });
});
