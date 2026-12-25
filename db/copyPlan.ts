import { randomUUID } from 'expo-crypto';
import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { workoutSplits, workoutTemplates, templateExercises } from './schema';

// Copies never own sessions or logs. An individual copy starts outside the weekly schedule.
export function copyPlan(kind: 'split' | 'workout', sourceId: string, title: string): string {
  const name = title.trim();
  if (!name) throw new Error('Missing copy name');
  const id = randomUUID();
  db.transaction(tx => {
    const src = kind === 'split'
      ? eq(workoutTemplates.splitId, sourceId)
      : eq(workoutTemplates.id, sourceId);
    const days = tx.select().from(workoutTemplates).where(src).all();
    if (kind === 'split') {
      const original = tx.select().from(workoutSplits).where(eq(workoutSplits.id, sourceId)).get();
      if (!original) throw new Error('Split unavailable');
      tx.insert(workoutSplits).values({ ...original, id, name, createdAt: new Date() }).run();
    } else if (!days.length) throw new Error('Workout unavailable');
    for (const day of days) {
      const templateId = kind === 'split' ? randomUUID() : id;
      tx.insert(workoutTemplates).values({
        ...day, id: templateId, createdAt: new Date(),
        ...(kind === 'split' ? { splitId: id } : { splitId: null, name, dayOfWeek: null, orderIndex: 0 }),
      }).run();
      const rows = tx.select().from(templateExercises).where(eq(templateExercises.templateId, day.id)).all();
      for (const row of rows) {
        tx.insert(templateExercises).values({ ...row, templateId, id: randomUUID() }).run();
      }
    }
  });
  return id;
}
