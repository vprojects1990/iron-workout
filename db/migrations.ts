import { db } from './index';
import { exercises, workoutTemplates, templateExercises, userSettings, workoutSplits } from './schema';
import { sql } from 'drizzle-orm';

export async function runMigrations() {
  // Create tables if they don't exist
  await db.run(sql`
    CREATE TABLE IF NOT EXISTS workout_splits (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      created_at INTEGER NOT NULL
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      primary_muscle TEXT NOT NULL,
      secondary_muscles TEXT,
      equipment TEXT NOT NULL,
      is_custom INTEGER NOT NULL DEFAULT 0
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS workout_templates (
      id TEXT PRIMARY KEY,
      split_id TEXT REFERENCES workout_splits(id),
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      order_index INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS template_exercises (
      id TEXT PRIMARY KEY,
      template_id TEXT NOT NULL REFERENCES workout_templates(id),
      exercise_id TEXT NOT NULL REFERENCES exercises(id),
      order_index INTEGER NOT NULL,
      target_rep_min INTEGER,
      target_rep_max INTEGER,
      target_sets INTEGER
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS workout_sessions (
      id TEXT PRIMARY KEY,
      template_id TEXT REFERENCES workout_templates(id),
      template_name TEXT NOT NULL,
      started_at INTEGER NOT NULL,
      completed_at INTEGER,
      duration_seconds INTEGER,
      exercise_swaps TEXT,
      session_state TEXT
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS set_logs (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES workout_sessions(id),
      exercise_id TEXT NOT NULL REFERENCES exercises(id),
      set_number INTEGER NOT NULL,
      reps INTEGER NOT NULL,
      weight REAL NOT NULL,
      rest_seconds INTEGER,
      rir INTEGER,
      is_warmup INTEGER NOT NULL DEFAULT 0
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS user_settings (
      id TEXT PRIMARY KEY DEFAULT 'default',
      weight_unit TEXT NOT NULL DEFAULT 'kg',
      default_rest_seconds INTEGER NOT NULL DEFAULT 90,
      theme TEXT NOT NULL DEFAULT 'system',
      hints_seen TEXT NOT NULL DEFAULT ''
    )
  `);

  // Per-exercise rest and unit, remembered between workouts (v1.8.2)
  await db.run(sql`
    CREATE TABLE IF NOT EXISTS exercise_preferences (
      exercise_id TEXT PRIMARY KEY REFERENCES exercises(id),
      rest_seconds INTEGER,
      weight_unit TEXT
    )
  `);

  // Initialize default settings if not exists
  await db.run(sql`
    INSERT OR IGNORE INTO user_settings (id, weight_unit, default_rest_seconds, theme)
    VALUES ('default', 'kg', 90, 'system')
  `);

  // Meal tracking tables
  await db.run(sql`
    CREATE TABLE IF NOT EXISTS meal_targets (
      id TEXT PRIMARY KEY DEFAULT 'default',
      calories INTEGER NOT NULL DEFAULT 2000,
      protein INTEGER NOT NULL DEFAULT 150,
      carbs INTEGER NOT NULL DEFAULT 250,
      fat INTEGER NOT NULL DEFAULT 65,
      updated_at INTEGER NOT NULL
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS meal_logs (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      name TEXT NOT NULL,
      calories INTEGER NOT NULL,
      protein REAL NOT NULL,
      carbs REAL NOT NULL,
      fat REAL NOT NULL,
      photo_filename TEXT,
      created_at INTEGER NOT NULL
    )
  `);

  await db.run(sql`
    CREATE INDEX IF NOT EXISTS idx_meal_logs_date ON meal_logs(date)
  `);

  // Per-lift history (Workout tab "Next up", Insights, exercise detail) looks sets up by
  // exercise and joins them to their session; without these every lookup scans every set
  await db.run(sql`
    CREATE INDEX IF NOT EXISTS idx_set_logs_exercise ON set_logs(exercise_id)
  `);
  await db.run(sql`
    CREATE INDEX IF NOT EXISTS idx_set_logs_session ON set_logs(session_id)
  `);

  // Initialize default meal targets
  await db.run(sql`
    INSERT OR IGNORE INTO meal_targets (id, calories, protein, carbs, fat, updated_at)
    VALUES ('default', 2000, 150, 250, 65, ${Math.floor(Date.now() / 1000)})
  `);

  // Food search cache tables
  await db.run(sql`
    CREATE TABLE IF NOT EXISTS food_cache (
      fdc_id INTEGER PRIMARY KEY,
      description TEXT NOT NULL,
      calories_per_100g REAL NOT NULL,
      protein_per_100g REAL NOT NULL,
      carbs_per_100g REAL NOT NULL,
      fat_per_100g REAL NOT NULL,
      cached_at INTEGER NOT NULL
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS food_search_cache (
      query TEXT PRIMARY KEY,
      fdc_ids TEXT NOT NULL,
      cached_at INTEGER NOT NULL
    )
  `);

  // Migration: Add split_id column to workout_templates if it doesn't exist
  // This handles databases created before splits were introduced
  try {
    await db.run(sql`ALTER TABLE workout_templates ADD COLUMN split_id TEXT REFERENCES workout_splits(id)`);
  } catch (e) {
    // Column already exists, ignore the error
  }

  // Migration: Add order_index column to workout_templates if it doesn't exist
  try {
    await db.run(sql`ALTER TABLE workout_templates ADD COLUMN order_index INTEGER NOT NULL DEFAULT 0`);
  } catch (e) {
    // Column already exists, ignore the error
  }

  // Migration: effort (rir) and warm-up flag on set_logs (v1.23.0)
  const setCols = await db.all<{ name: string }>(sql`PRAGMA table_info(set_logs)`);
  if (!setCols.some(col => col.name === 'rir')) {
    await db.run(sql`ALTER TABLE set_logs ADD COLUMN rir INTEGER`);
  }
  if (!setCols.some(col => col.name === 'is_warmup')) {
    await db.run(sql`ALTER TABLE set_logs ADD COLUMN is_warmup INTEGER NOT NULL DEFAULT 0`);
  }

  // Migration: one-time workout hints already seen (v1.27.0)
  const settingsCols = await db.all<{ name: string }>(sql`PRAGMA table_info(user_settings)`);
  if (!settingsCols.some(c => c.name === 'personalisation')) {
    await db.run(sql`ALTER TABLE user_settings ADD COLUMN personalisation TEXT NOT NULL DEFAULT '{}'`);
  }
  if (!settingsCols.some(col => col.name === 'hints_seen')) {
    await db.run(sql`ALTER TABLE user_settings ADD COLUMN hints_seen TEXT NOT NULL DEFAULT ''`);
  }

  // Migration: Add exercise_swaps to workout_sessions (Replace Exercise, v1.21.0)
  const sessionCols = await db.all<{ name: string }>(sql`PRAGMA table_info(workout_sessions)`);
  if (!sessionCols.some(col => col.name === 'exercise_swaps')) {
    await db.run(sql`ALTER TABLE workout_sessions ADD COLUMN exercise_swaps TEXT`);
  }
  // Migration: the shape of a workout in progress, so a restart restores it exactly (v1.32.0)
  if (!sessionCols.some(col => col.name === 'session_state')) {
    await db.run(sql`ALTER TABLE workout_sessions ADD COLUMN session_state TEXT`);
  }

  // Migration: Add day_of_week column to workout_templates if it doesn't exist
  try {
    await db.run(sql`ALTER TABLE workout_templates ADD COLUMN day_of_week INTEGER`);
  } catch (e) {
    // Column already exists, ignore the error
  }

  // Migration: Make target columns nullable in template_exercises
  // SQLite doesn't support ALTER COLUMN, so we recreate the table
  try {
    // Check if migration is needed by looking for NOT NULL on target_rep_min
    const tableInfo = await db.all<{ name: string; notnull: number }>(
      sql`PRAGMA table_info(template_exercises)`
    );
    const targetRepMinCol = tableInfo.find(col => col.name === 'target_rep_min');
    if (targetRepMinCol && targetRepMinCol.notnull === 1) {
      await db.run(sql`BEGIN TRANSACTION`);
      try {
        await db.run(sql`
          CREATE TABLE template_exercises_new (
            id TEXT PRIMARY KEY,
            template_id TEXT NOT NULL REFERENCES workout_templates(id),
            exercise_id TEXT NOT NULL REFERENCES exercises(id),
            order_index INTEGER NOT NULL,
            target_rep_min INTEGER,
            target_rep_max INTEGER,
            target_sets INTEGER
          )
        `);
        await db.run(sql`
          INSERT INTO template_exercises_new
          SELECT id, template_id, exercise_id, order_index, target_rep_min, target_rep_max, target_sets
          FROM template_exercises
        `);
        await db.run(sql`DROP TABLE template_exercises`);
        await db.run(sql`ALTER TABLE template_exercises_new RENAME TO template_exercises`);
        await db.run(sql`COMMIT`);
      } catch (migrationError) {
        await db.run(sql`ROLLBACK`);
        throw migrationError;
      }
    }
  } catch (e) {
    // Migration already applied or table doesn't exist yet (will be created above)
  }

  // Add after the legacy nullable-target rebuild so upgrades keep the new column.
  const columns = await db.all<{ name: string }>(sql`PRAGMA table_info(template_exercises)`);
  if (!columns.some(column => column.name === 'rest_seconds')) {
    await db.run(sql`ALTER TABLE template_exercises ADD COLUMN rest_seconds INTEGER`);
  }

  const preferenceColumns = await db.all<{ name: string }>(sql`PRAGMA table_info(exercise_preferences)`);
  if (!preferenceColumns.some(column => column.name === 'favourite')) {
    await db.run(sql`ALTER TABLE exercise_preferences ADD COLUMN favourite INTEGER NOT NULL DEFAULT 0`);
  }
}
