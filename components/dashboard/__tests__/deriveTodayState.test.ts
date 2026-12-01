import { deriveTodayState, formatElapsed } from '../deriveTodayState';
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
    expect(r).toEqual({ kind: 'resume', name: 'Upper A', templateId: 'ua', detail: 'In progress · 23 min · 5 of 12 sets logged' });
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
    expect(r).toMatchObject({ kind: 'start', template: lowerA, detail: 'Scheduled for today · 4 exercises' });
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
