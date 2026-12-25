import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { exercisePreferences, userSettings } from './schema';
import { convertWeight } from '@/hooks/useSettings';

export function saveFavourite(exerciseId: string, favourite: boolean) {
  db.insert(exercisePreferences).values({ exerciseId, favourite })
    .onConflictDoUpdate({ target: exercisePreferences.exerciseId, set: { favourite } }).run();
}

export function readFavourites() {
  return new Set(db.select().from(exercisePreferences).all().filter(row => row.favourite).map(row => row.exerciseId));
}

/** One query for the heaviest working set from each lift's latest completed session. */
export async function readPerformance() {
  const unit = db.select().from(userSettings).get()?.weightUnit;
  const rows = await db.all<{ id: string; weight: number; reps: number; override: string | null }>(sql`
    WITH ranked AS (
      SELECT l.exercise_id AS id, l.weight, l.reps,
        ROW_NUMBER() OVER (PARTITION BY l.exercise_id ORDER BY s.completed_at DESC,
          s.id DESC, l.weight DESC, l.reps DESC, l.set_number) AS position
      FROM set_logs l JOIN workout_sessions s ON s.id = l.session_id
      WHERE s.completed_at IS NOT NULL AND l.is_warmup = 0
    )
    SELECT r.id, r.weight, r.reps, p.weight_unit AS override
    FROM ranked r LEFT JOIN exercise_preferences p ON p.exercise_id = r.id
    WHERE r.position = 1
  `);
  return new Map(rows.map(row => {
    const display = (row.override ?? unit) === 'lbs' ? 'lbs' : 'kg';
    const weight = Math.round(convertWeight(row.weight, display) * 100) / 100;
    return [row.id, weight ? weight + ' ' + display + ' × ' + row.reps : row.reps + ' reps'];
  }));
}
