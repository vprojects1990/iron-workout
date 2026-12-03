import { FULL_DAYS } from '@/constants/Labels';
import { stripDayPrefix } from './nextWorkout';

/**
 * Editing a split's structure: its name and description, and its days (name, weekday, which
 * ones exist). A day's exercises are edited separately, in the day editor.
 */

/** A day as it is being edited. `id` is null for a day added in this edit. */
export type EditableDay = {
  /** Stable key for the list, also for new days. */
  key: string;
  id: string | null;
  /** The part of the name after the weekday, e.g. "Upper" in "Monday - Upper". */
  suffix: string;
  /** 0 = Monday … 6 = Sunday, or null for "any day". */
  dayOfWeek: number | null;
  exerciseCount: number;
};

export type OriginalDay = {
  id: string;
  name: string;
  dayOfWeek: number | null;
  exerciseCount: number;
  /** Stored order in the split. */
  orderIndex: number;
};

export type SplitEditPlan = {
  /** Null when the name and description are unchanged (or there is no split: standalone workouts). */
  split: { name: string; description: string | null } | null;
  updates: { id: string; name: string; dayOfWeek: number | null; orderIndex: number }[];
  inserts: { name: string; dayOfWeek: number | null; orderIndex: number }[];
  deletes: string[];
};

/** The stored name: "Monday - Upper", as the split wizard names days, or just "Upper" with no weekday. */
export function dayDisplayName(suffix: string, dayOfWeek: number | null): string {
  const s = suffix.trim();
  return dayOfWeek === null ? s : `${FULL_DAYS[dayOfWeek]} - ${s}`;
}

export function toEditableDays(days: readonly OriginalDay[]): EditableDay[] {
  return sortDays(
    days.map(d => ({
      key: d.id,
      id: d.id,
      suffix: stripDayPrefix(d.name),
      dayOfWeek: d.dayOfWeek,
      exerciseCount: d.exerciseCount,
    }))
  );
}

/** By weekday, Monday first; days with no weekday last, in their current order. */
export function sortDays<T extends { dayOfWeek: number | null }>(days: readonly T[]): T[] {
  return days
    .map((d, i) => ({ d, i }))
    .sort((a, b) => (a.d.dayOfWeek ?? 7) - (b.d.dayOfWeek ?? 7) || a.i - b.i)
    .map(x => x.d);
}

/** The first weekday no day is using yet, for a new day; null when all seven are taken. */
export function firstFreeWeekday(days: readonly { dayOfWeek: number | null }[]): number | null {
  const used = new Set(days.map(d => d.dayOfWeek));
  for (let d = 0; d < 7; d++) if (!used.has(d)) return d;
  return null;
}

/** Problems that stop a save, as sentences for an alert. Empty when it can be saved. */
export function validateSplitEdit(
  name: string | null,
  days: readonly EditableDay[]
): string[] {
  const errors: string[] = [];
  if (name !== null && name.trim().length === 0) errors.push('Give the split a name.');
  if (name !== null && days.length === 0) errors.push('A split needs at least one day. To remove it, use Delete Split.');
  if (days.some(d => d.suffix.trim().length === 0)) errors.push('Every day needs a name.');
  const taken = new Set<number>();
  for (const d of days) {
    if (d.dayOfWeek === null) continue;
    if (taken.has(d.dayOfWeek)) {
      errors.push(`Two days are on ${FULL_DAYS[d.dayOfWeek]}. Each weekday can have one workout.`);
      break;
    }
    taken.add(d.dayOfWeek);
  }
  return errors;
}

/**
 * What to write. `original.name` is null for standalone workouts (no split row).
 *
 * Compared with what the screen showed, not the stored strings: a day's name is only rewritten
 * when its name or weekday was changed here, so an older name ("Upper" on a Monday, or a
 * prefix that doesn't match its weekday) is left alone unless it's edited. Days are only
 * renumbered (into weekday order) when a day was added, removed or moved to another weekday.
 */
export function planSplitEdit(
  original: { name: string | null; description: string | null; days: readonly OriginalDay[] },
  edited: { name: string | null; description: string; days: readonly EditableDay[] }
): SplitEditPlan {
  const description = edited.description.trim() || null;
  const split =
    original.name !== null &&
    edited.name !== null &&
    (edited.name.trim() !== original.name.trim() || description !== (original.description?.trim() || null))
      ? { name: edited.name.trim(), description }
      : null;

  const baseline = new Map(toEditableDays(original.days).map(d => [d.id, d]));
  const stored = new Map(original.days.map(d => [d.id, d]));
  const kept = new Set(edited.days.map(d => d.id));
  const deletes = original.days.filter(d => !kept.has(d.id)).map(d => d.id);

  const changed = (d: EditableDay) => {
    const was = d.id ? baseline.get(d.id) : undefined;
    return !was || was.suffix.trim() !== d.suffix.trim() || was.dayOfWeek !== d.dayOfWeek;
  };
  const moved = edited.days.some(d => d.id === null || baseline.get(d.id)?.dayOfWeek !== d.dayOfWeek);
  const renumber = moved || deletes.length > 0;

  const plan: SplitEditPlan = { split, updates: [], inserts: [], deletes };
  sortDays(edited.days).forEach((d, i) => {
    if (d.id === null) {
      plan.inserts.push({ name: dayDisplayName(d.suffix, d.dayOfWeek), dayOfWeek: d.dayOfWeek, orderIndex: i });
      return;
    }
    const was = stored.get(d.id);
    if (!was) return;
    const name = changed(d) ? dayDisplayName(d.suffix, d.dayOfWeek) : was.name;
    const orderIndex = renumber ? i : was.orderIndex;
    if (name !== was.name || d.dayOfWeek !== was.dayOfWeek || orderIndex !== was.orderIndex) {
      plan.updates.push({ id: d.id, name, dayOfWeek: d.dayOfWeek, orderIndex });
    }
  });
  return plan;
}

export function isEmptyPlan(plan: SplitEditPlan): boolean {
  return !plan.split && plan.updates.length === 0 && plan.inserts.length === 0 && plan.deletes.length === 0;
}
