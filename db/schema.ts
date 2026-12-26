import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

// Workout splits - containers for workout templates (e.g., "4-Day Upper/Lower")
export const workoutSplits = sqliteTable('workout_splits', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// Exercises table - the library of available exercises
export const exercises = sqliteTable('exercises', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  primaryMuscle: text('primary_muscle').notNull(),
  secondaryMuscles: text('secondary_muscles'), // JSON array stored as string
  equipment: text('equipment').notNull(), // barbell | dumbbell | cable | machine | bodyweight
  isCustom: integer('is_custom', { mode: 'boolean' }).notNull().default(false),
});

// Workout templates - saved workout routines
export const workoutTemplates = sqliteTable('workout_templates', {
  id: text('id').primaryKey(),
  splitId: text('split_id').references(() => workoutSplits.id), // null for standalone workouts
  name: text('name').notNull(),
  type: text('type').notNull(), // upper | lower | custom
  orderIndex: integer('order_index').notNull().default(0),
  dayOfWeek: integer('day_of_week'), // 0=Mon, 1=Tue, ..., 6=Sun (nullable for backwards compat)
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// Template exercises - exercises within a template with order and rep ranges
export const templateExercises = sqliteTable('template_exercises', {
  id: text('id').primaryKey(),
  templateId: text('template_id').notNull().references(() => workoutTemplates.id),
  exerciseId: text('exercise_id').notNull().references(() => exercises.id),
  orderIndex: integer('order_index').notNull(),
  targetRepMin: integer('target_rep_min'),
  targetRepMax: integer('target_rep_max'),
  targetSets: integer('target_sets'),
  restSeconds: integer('rest_seconds'),
});

// Workout sessions - completed workouts
export const workoutSessions = sqliteTable('workout_sessions', {
  id: text('id').primaryKey(),
  templateId: text('template_id').references(() => workoutTemplates.id),
  templateName: text('template_name').notNull(), // Denormalized for history display
  startedAt: integer('started_at', { mode: 'timestamp' }).notNull(),
  completedAt: integer('completed_at', { mode: 'timestamp' }),
  durationSeconds: integer('duration_seconds'),
  // JSON { templateExerciseId: replacementExerciseId } for exercises replaced in a workout in progress
  exerciseSwaps: text('exercise_swaps'),
  // JSON shape of a workout in progress (contexts/sessionState.ts); cleared when it's finished
  sessionState: text('session_state'),
});

// Set logs - individual sets within a session
export const setLogs = sqliteTable('set_logs', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull().references(() => workoutSessions.id),
  exerciseId: text('exercise_id').notNull().references(() => exercises.id),
  setNumber: integer('set_number').notNull(),
  reps: integer('reps').notNull(),
  weight: real('weight').notNull(),
  restSeconds: integer('rest_seconds'),
  // Reps in reserve (3 = 3+, 0 = failure); null = not rated
  rir: integer('rir'),
  isWarmup: integer('is_warmup', { mode: 'boolean' }).notNull().default(false),
});

// Daily macro targets - single row, user updates as needed
export const mealTargets = sqliteTable('meal_targets', {
  id: text('id').primaryKey().default('default'),
  calories: integer('calories').notNull().default(2000),
  protein: integer('protein').notNull().default(150),
  carbs: integer('carbs').notNull().default(250),
  fat: integer('fat').notNull().default(65),
  updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

// Individual meal log entries
export const mealLogs = sqliteTable('meal_logs', {
  id: text('id').primaryKey(),
  date: text('date').notNull(), // YYYY-MM-DD format
  name: text('name').notNull(),
  calories: integer('calories').notNull(),
  protein: real('protein').notNull(),
  carbs: real('carbs').notNull(),
  fat: real('fat').notNull(),
  photoFilename: text('photo_filename'), // relative filename, nullable
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
});

// Food search cache - stores nutrient data per USDA food item
export const foodCache = sqliteTable('food_cache', {
  fdcId: integer('fdc_id').primaryKey(),
  description: text('description').notNull(),
  caloriesPer100g: real('calories_per_100g').notNull(),
  proteinPer100g: real('protein_per_100g').notNull(),
  carbsPer100g: real('carbs_per_100g').notNull(),
  fatPer100g: real('fat_per_100g').notNull(),
  cachedAt: integer('cached_at').notNull(),
});

// Food search query cache - maps queries to result IDs
export const foodSearchCache = sqliteTable('food_search_cache', {
  query: text('query').primaryKey(),
  fdcIds: text('fdc_ids').notNull(), // JSON array of fdc_id integers
  cachedAt: integer('cached_at').notNull(),
});

// User settings
export const userSettings = sqliteTable('user_settings', {
  personalisation: text('personalisation').notNull().default('{}'),
  id: text('id').primaryKey().default('default'),
  weightUnit: text('weight_unit').notNull().default('kg'), // kg | lbs
  defaultRestSeconds: integer('default_rest_seconds').notNull().default(90),
  theme: text('theme').notNull().default('system'), // light | dark | system
  // One-time workout hints already shown and dismissed, comma-separated ids (v1.27.0)
  hintsSeen: text('hints_seen').notNull().default(''),
});

// Per-exercise preferences that outlive a workout (rest time, unit override)
export const exercisePreferences = sqliteTable('exercise_preferences', {
  favourite: integer('favourite', { mode: 'boolean' }).notNull().default(false),
  exerciseId: text('exercise_id').primaryKey().references(() => exercises.id),
  restSeconds: integer('rest_seconds'), // null = use the default rest
  weightUnit: text('weight_unit'), // kg | lbs | null = use the app setting
});

// Type exports
export type WorkoutSplit = typeof workoutSplits.$inferSelect;
export type NewWorkoutSplit = typeof workoutSplits.$inferInsert;
export type Exercise = typeof exercises.$inferSelect;
export type NewExercise = typeof exercises.$inferInsert;
export type WorkoutTemplate = typeof workoutTemplates.$inferSelect;
export type NewWorkoutTemplate = typeof workoutTemplates.$inferInsert;
export type TemplateExercise = typeof templateExercises.$inferSelect;
export type NewTemplateExercise = typeof templateExercises.$inferInsert;
export type WorkoutSession = typeof workoutSessions.$inferSelect;
export type NewWorkoutSession = typeof workoutSessions.$inferInsert;
export type SetLog = typeof setLogs.$inferSelect;
export type NewSetLog = typeof setLogs.$inferInsert;
export type UserSettings = typeof userSettings.$inferSelect;
export type MealTarget = typeof mealTargets.$inferSelect;
export type NewMealTarget = typeof mealTargets.$inferInsert;
export type MealLog = typeof mealLogs.$inferSelect;
export type NewMealLog = typeof mealLogs.$inferInsert;
export type FoodCache = typeof foodCache.$inferSelect;
export type FoodSearchCache = typeof foodSearchCache.$inferSelect;
export type ExercisePreference = typeof exercisePreferences.$inferSelect;
