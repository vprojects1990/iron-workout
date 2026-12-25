import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { workoutSessions, templateExercises, workoutSplits, workoutTemplates } from '@/db/schema';
import { fetchTemplateDetails } from '@/db/queries';
import type { OriginalDay, SplitEditPlan } from '@/utils/splitEdit';

type Transactor = Pick<typeof db, 'transaction'>;

/**
 * Save an Edit Split in one synchronous transaction (Drizzle's expo-sqlite transactions must not
 * be async; `.run()` only): the split's details, each day's name / weekday / order, new days
 * (no exercises yet) and removed days with their exercises. Logged workouts are kept, as when a
 * day is deleted from the Workout tab. `splitId` is null for standalone workouts.
 */
export function applySplitEdit(splitId: string | null, plan: SplitEditPlan, database: Transactor = db): void {
  // An empty id would scope to nothing sensible and create days no list shows
  if (splitId === '') throw new Error('applySplitEdit: empty split id');
  // Every day write is also scoped to this split (or to standalone workouts), so a wrong id can
  // never touch another split's days
  const inThisSplit = splitId ? eq(workoutTemplates.splitId, splitId) : isNull(workoutTemplates.splitId);
  database.transaction(tx => {
    if (splitId && plan.split) {
      tx.update(workoutSplits)
        .set({ name: plan.split.name, description: plan.split.description })
        .where(eq(workoutSplits.id, splitId))
        .run();
    }
    for (const u of plan.updates) {
      tx.update(workoutTemplates)
        .set({ name: u.name, dayOfWeek: u.dayOfWeek, orderIndex: u.orderIndex })
        .where(and(eq(workoutTemplates.id, u.id), inThisSplit))
        .run();
    }
    plan.inserts.forEach((d, i) => {
      tx.insert(workoutTemplates)
        .values({
          id: `template-${Date.now()}-${Math.random().toString(36).substring(2, 11)}-${i}`,
          splitId,
          name: d.name,
          type: 'custom',
          orderIndex: d.orderIndex,
          dayOfWeek: d.dayOfWeek,
          createdAt: new Date(),
        })
        .run();
    });
    if (plan.deletes.length > 0) {
      const ids = tx
        .select({ id: workoutTemplates.id })
        .from(workoutTemplates)
        .where(and(inArray(workoutTemplates.id, plan.deletes), inThisSplit))
        .all()
        .map(r => r.id);
      if (ids.length > 0) {
        tx.update(workoutSessions).set({ templateId: null }).where(inArray(workoutSessions.templateId, ids)).run();
        tx.delete(templateExercises).where(inArray(templateExercises.templateId, ids)).run();
        tx.delete(workoutTemplates).where(inArray(workoutTemplates.id, ids)).run();
      }
    }
  });
}

export type SplitForEdit = {
  /** Null for standalone workouts. */
  name: string | null;
  description: string | null;
  days: OriginalDay[];
};

/** A split (or the standalone workouts, when splitId is null) as Edit Split starts from it, days in order. */
export async function loadSplitForEdit(splitId: string | null): Promise<SplitForEdit | null> {
  if (splitId === '') return null;
  let name: string | null = null;
  let description: string | null = null;
  if (splitId) {
    const [split] = await db.select().from(workoutSplits).where(eq(workoutSplits.id, splitId)).limit(1);
    if (!split) return null;
    name = split.name;
    description = split.description;
  }
  const templates = await db
    .select({ id: workoutTemplates.id, name: workoutTemplates.name, dayOfWeek: workoutTemplates.dayOfWeek, orderIndex: workoutTemplates.orderIndex })
    .from(workoutTemplates)
    .where(splitId ? eq(workoutTemplates.splitId, splitId) : isNull(workoutTemplates.splitId))
    .orderBy(asc(workoutTemplates.orderIndex));
  const { exerciseCounts } = fetchTemplateDetails(templates.map(t => t.id));
  return {
    name,
    description,
    days: templates.map(t => ({
      id: t.id,
      name: t.name,
      dayOfWeek: t.dayOfWeek,
      orderIndex: t.orderIndex,
      exerciseCount: exerciseCounts.get(t.id) ?? 0,
    })),
  };
}

/** Exercise counts for days, refreshed after the day editor saves. */
export function loadExerciseCounts(templateIds: string[]): Map<string, number> {
  return fetchTemplateDetails(templateIds).exerciseCounts;
}
