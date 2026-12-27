import type { TemplateWithDetails } from '@/hooks/useWorkoutTemplates';
import type { NextWorkoutNote } from '@/utils/nextWorkout';
import { describeWorkoutSize, type WorkoutEstimate } from '@/utils/workoutEstimate';

export type TodayKind =
  | { kind: 'resume'; completion?: number; name: string; templateId: string | null; detail: string }
  | { kind: 'start'; template: TemplateWithDetails; detail: string; context?: string; restUntil?: string }
  | { kind: 'done'; next: NextWorkoutNote | null }
  | { kind: 'setup' }
  | { kind: 'none' };

interface Input {
  active: { templateName: string; templateId: string | null; startedAt: Date; loggedSets: number; totalSets: number } | null;
  templates: TemplateWithDetails[];
  workedOutToday: boolean;
  suggestion: { template: TemplateWithDetails; reason: string; restUntil?: string } | null;
  /** The next scheduled workout, shown once today is logged. */
  nextWorkout?: NextWorkoutNote | null;
  /** Sets and minutes the workout took recently, shown before you start (null if unknown). */
  estimateFor?: (templateId: string) => WorkoutEstimate | null;
  now?: Date;
}

export function formatElapsed(startedAt: Date, now: Date = new Date()): string {
  const mins = Math.max(0, Math.floor((now.getTime() - startedAt.getTime()) / 60000));
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h ${mins % 60} min`;
  return `${Math.floor(hours / 24)} d`;
}

/**
 * The single primary action on the Workout tab.
 * Priority: resume an in-progress workout > set up (no templates) > logged today >
 * today's suggestion > first template (fallback when no suggestion is available).
 */
export function deriveTodayState({ active, templates, workedOutToday, suggestion, nextWorkout = null, estimateFor, now = new Date() }: Input): TodayKind {
  if (active) {
    const elapsed = formatElapsed(active.startedAt, now);
    return {
      kind: 'resume',
      name: active.templateName,
      completion: active.totalSets ? Math.min(1,active.loggedSets/active.totalSets) : undefined,
      templateId: active.templateId,
      detail: active.totalSets > 0
        ? `In progress · ${elapsed} · ${active.loggedSets} of ${active.totalSets} sets logged`
        : `In progress · ${elapsed}`,
    };
  }
  if (templates.length === 0) return { kind: 'setup' };
  if (workedOutToday) return { kind: 'done', next: nextWorkout };
  // What you're signing up for, before you start: exercises, sets and time
  const size = (t: TemplateWithDetails) => describeWorkoutSize(t.exerciseCount, estimateFor?.(t.id) ?? null);
  if (suggestion) {
    return { kind: 'start', template: suggestion.template, detail: size(suggestion.template), context: suggestion.reason, restUntil: suggestion.restUntil };
  }
  const first = templates[0];
  return { kind: 'start', template: first, detail: size(first) };
}

/**
 * Whether the Next up lifts belong to the session the hero card is about, so they can sit above
 * its button: the workout in progress (never an empty one), today's start, or the named next
 * workout once today is logged. Anything else would put one workout's lifts under another's name.
 */
export function liftsMatchHero(hero: TodayKind, nextUpTemplateId: string | null): boolean {
  if (nextUpTemplateId === null) return false;
  switch (hero.kind) {
    case 'resume':
      return hero.templateId === nextUpTemplateId;
    case 'start':
      return hero.template.id === nextUpTemplateId;
    case 'done':
      return hero.next !== null;
    default:
      return false;
  }
}
