import { FULL_DAYS } from '@/constants/Labels';

export type ScheduledTemplate = {
  id: string;
  splitId: string | null;
  name: string;
  /** 0 = Monday … 6 = Sunday; null when the template has no weekday. */
  dayOfWeek: number | null;
  orderIndex: number;
};

export type NextWorkout = {
  /** The template's id, to load its exercises. */
  id: string;
  name: string;
  dayOfWeek: number;
  /** 1 = tomorrow … 7 = the same weekday next week. */
  daysAway: number;
  /** Weekdays between today and the next workout, in order. */
  restDays: number[];
};

/** JavaScript's getDay() (Sunday = 0) as Monday = 0, the app's weekday numbering. */
export function mondayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

/** A late session finished after midnight still belongs to the evening it started. */
const DAY_ROLLOVER_HOUR = 4;

/** The training day `now` falls on: before 4am counts as the previous day. */
export function trainingDay(now: Date): number {
  return mondayIndex(new Date(now.getTime() - DAY_ROLLOVER_HOUR * 60 * 60 * 1000));
}

const DAY_PREFIX = new RegExp(`^(${FULL_DAYS.join('|')})\\s*-\\s*`, 'i');

/** "Thursday - Lower" → "Lower" (the split wizard names templates after their day). */
export function stripDayPrefix(name: string): string {
  const stripped = name.replace(DAY_PREFIX, '').trim();
  return stripped.length > 0 ? stripped : name;
}

/**
 * The next scheduled workout after `now`, from the finished template's split. When the finished
 * workout has no split (or its split has no weekdays), uses the scheduled templates only if they
 * all belong to one plan; templates from several splits can't say which is current, so null.
 * Looks 1 to 7 days ahead from the training day (before 4am counts as the day before). The
 * template just finished is skipped until the same day next week, so doing Thursday's workout
 * early never answers "Next: Thursday's workout, tomorrow". Returns null when nothing is scheduled.
 */
export function findNextWorkout(
  templates: readonly ScheduledTemplate[],
  finishedTemplateId: string | null,
  now: Date
): NextWorkout | null {
  return nextFromDay(templates, finishedTemplateId, trainingDay(now));
}

/** Home uses the calendar weekday, even before the 4am session rollover. */
export function restDayPreview(templates: readonly ScheduledTemplate[], today: number): NextWorkout | null {
  if (templates.some(t => t.dayOfWeek === today)) return null;
  return nextFromDay(templates, null, today);
}

function nextFromDay(templates: readonly ScheduledTemplate[], finishedTemplateId: string | null, today: number): NextWorkout | null {
  const scheduled = templates.filter((t): t is ScheduledTemplate & { dayOfWeek: number } => t.dayOfWeek !== null);
  const splitId = templates.find(t => t.id === finishedTemplateId)?.splitId ?? null;
  const inSplit = splitId ? scheduled.filter(t => t.splitId === splitId) : [];
  const plans = new Set(scheduled.map(t => t.splitId));
  const pool = inSplit.length > 0 ? inSplit : plans.size === 1 ? scheduled : [];
  if (pool.length === 0) return null;

  for (let daysAway = 1; daysAway <= 7; daysAway++) {
    const day = (today + daysAway) % 7;
    const match = pool
      .filter(t => t.dayOfWeek === day && (t.id !== finishedTemplateId || daysAway === 7))
      .sort((a, b) => a.orderIndex - b.orderIndex)[0];
    if (match) {
      const restDays = Array.from({ length: daysAway - 1 }, (_, i) => (today + i + 1) % 7);
      return { id: match.id, name: stripDayPrefix(match.name), dayOfWeek: day, daysAway, restDays };
    }
  }
  return null;
}

function joinDays(days: readonly string[]): string {
  if (days.length <= 1) return days[0] ?? '';
  return `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`;
}

/** The two lines for the Workout Logged screen. `rest` is null when there's no rest day. */
export function formatNextWorkout(next: NextWorkout): NextWorkoutNote {
  const dayName = FULL_DAYS[next.dayOfWeek];
  const when = next.daysAway === 1 ? 'tomorrow' : next.daysAway === 7 ? `next ${dayName}` : dayName;
  const restNames = next.restDays.map(d => FULL_DAYS[d] as string);
  const rest =
    restNames.length === 0
      ? null
      : restNames.length === 1
        ? `${restNames[0]} is a rest day. Take it easy.`
        : restNames.length <= 3
          ? `Rest days: ${joinDays(restNames)}. Take it easy.`
          : // A long list reads badly: say when rest ends instead
            `Rest until ${when}. Take it easy.`;
  return { next: `Next: ${next.name}, ${when}`, rest };
}

export type NextWorkoutNote = { next: string; rest: string | null };

/**
 * The Workout tab's note once today is logged: the next workout after today's most recently
 * finished session, counted from when it finished (the same as the finish screen). A session
 * finished after midnight belongs to the day before (4am rollover); then "tomorrow" would be
 * wrong all day today, so there's no note and the card keeps its placeholder.
 */
export function nextWorkoutForToday(
  todaySessions: readonly { templateId: string | null; completedAt: Date | null }[],
  templates: readonly ScheduledTemplate[],
  now: Date = new Date()
): NextWorkoutNote | null {
  const next = nextWorkoutAfterToday(todaySessions, templates, now);
  return next ? formatNextWorkout(next) : null;
}

/** The workout after today's most recently finished session (see nextWorkoutForToday). */
export function nextWorkoutAfterToday(
  todaySessions: readonly { templateId: string | null; completedAt: Date | null }[],
  templates: readonly ScheduledTemplate[],
  now: Date = new Date()
): NextWorkout | null {
  let latest: { templateId: string | null; completedAt: Date } | null = null;
  for (const s of todaySessions) {
    if (s.completedAt && (!latest || s.completedAt > latest.completedAt)) {
      latest = { templateId: s.templateId, completedAt: s.completedAt };
    }
  }
  if (!latest || trainingDay(latest.completedAt) !== mondayIndex(now)) return null;
  return findNextWorkout(templates, latest.templateId, latest.completedAt);
}
