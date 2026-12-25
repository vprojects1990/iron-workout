import { planOverview } from '@/utils/planOverview';
import { useState, useEffect, useCallback } from 'react';
import { db } from '@/db';
import { workoutSessions, workoutTemplates, templateExercises, exercises, workoutSplits } from '@/db/schema';
import { eq, inArray } from 'drizzle-orm';
import { fetchTemplateDetails, fetchTemplateExercisesWithDetails } from '@/db/queries';
import * as Crypto from 'expo-crypto';
import { validateCustomExercise, type CustomExerciseInput } from '@/utils/customExercise';
import type { TemplateTargets } from '@/utils/templateTargets';

export type TemplateWithDetails = {
  minutes?: number;
  muscles?: string[];
  id: string;
  name: string;
  type: string;
  exerciseCount: number;
  lastPerformed: Date | null;
  orderIndex: number;
  dayOfWeek: number | null;
};

export type SplitWithTemplates = {
  id: string;
  name: string;
  description: string | null;
  templates: TemplateWithDetails[];
};

// Helper type for internal use with splitId
type TemplateWithSplitId = TemplateWithDetails & { splitId: string | null };

export function useWorkoutSplits() {
  const [splits, setSplits] = useState<SplitWithTemplates[]>([]);
  const [standaloneTemplates, setStandaloneTemplates] = useState<TemplateWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchSplits = useCallback(async () => {
    try {
      setLoading(true);

      // Get all splits
      const allSplits = await db.select().from(workoutSplits);

      // Get all templates
      const allTemplates = await db.select().from(workoutTemplates);

      if (allTemplates.length === 0) {
        setSplits(allSplits.map(split => ({
          id: split.id,
          name: split.name,
          description: split.description,
          templates: [],
        })));
        setStandaloneTemplates([]);
        setError(null);
        return;
      }

      // Batch fetch template details (exercise counts and last performed)
      const templateIds = allTemplates.map(t => t.id);
      const { exerciseCounts, lastPerformed } = fetchTemplateDetails(templateIds);

      const movements = await db.select({
        templateId: templateExercises.templateId, muscle: exercises.primaryMuscle,
        sets: templateExercises.targetSets, rest: templateExercises.restSeconds,
      }).from(templateExercises).innerJoin(exercises, eq(exercises.id, templateExercises.exerciseId))
        .orderBy(templateExercises.orderIndex);
      const plans = new Map<string, typeof movements>();
      for (const row of movements) {
        const list = plans.get(row.templateId) ?? [];
        list.push(row);
        plans.set(row.templateId, list);
      }
      // Build templates with details using the batch results
      const templatesWithDetails: TemplateWithSplitId[] = allTemplates.map(template => ({
        id: template.id,
        splitId: template.splitId,
        ...planOverview(plans.get(template.id) ?? []),
        name: template.name,
        type: template.type,
        orderIndex: template.orderIndex,
        dayOfWeek: template.dayOfWeek,
        exerciseCount: exerciseCounts.get(template.id) ?? 0,
        lastPerformed: lastPerformed.get(template.id) ?? null,
      }));

      // Group templates by split
      const splitsWithTemplates = allSplits.map(split => ({
        id: split.id,
        name: split.name,
        description: split.description,
        templates: templatesWithDetails
          .filter(t => t.splitId === split.id)
          .sort((a, b) => a.orderIndex - b.orderIndex)
          .map(({ splitId, ...rest }) => rest),
      }));

      // Get standalone templates (no split)
      const standalone = templatesWithDetails
        .filter(t => !t.splitId)
        .map(({ splitId, ...rest }) => rest);

      setSplits(splitsWithTemplates);
      setStandaloneTemplates(standalone);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch splits'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSplits();
  }, [fetchSplits]);

  return { splits, standaloneTemplates, loading, error, refetch: fetchSplits };
}

// Keep the old hook for backwards compatibility
export function useWorkoutTemplates() {
  const [templates, setTemplates] = useState<TemplateWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchTemplates = useCallback(async () => {
    try {
      setLoading(true);

      const allTemplates = await db.select().from(workoutTemplates);

      if (allTemplates.length === 0) {
        setTemplates([]);
        setError(null);
        return;
      }

      // Batch fetch template details (exercise counts and last performed)
      const templateIds = allTemplates.map(t => t.id);
      const { exerciseCounts, lastPerformed } = fetchTemplateDetails(templateIds);

      // Build templates with details using the batch results
      const templatesWithDetails: TemplateWithDetails[] = allTemplates.map(template => ({
        id: template.id,
        name: template.name,
        type: template.type,
        orderIndex: template.orderIndex,
        dayOfWeek: template.dayOfWeek,
        exerciseCount: exerciseCounts.get(template.id) ?? 0,
        lastPerformed: lastPerformed.get(template.id) ?? null,
      }));

      setTemplates(templatesWithDetails);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch templates'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  return { templates, loading, error, refetch: fetchTemplates };
}

export type TemplateExerciseWithDetails = {
  id: string;
  exerciseId: string;
  name: string;
  equipment: string;
  primaryMuscle: string;
  targetRepMin: number | null;
  targetRepMax: number | null;
  targetSets: number | null;
  restSeconds?: number | null;
  orderIndex: number;
};

export function useTemplateExercises(templateId: string | null) {
  const [exerciseList, setExerciseList] = useState<TemplateExerciseWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchExercises = useCallback(() => {
    if (!templateId) {
      setExerciseList([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const result = fetchTemplateExercisesWithDetails(templateId);
      setExerciseList(result);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch exercises'));
    } finally {
      setLoading(false);
    }
  }, [templateId]);

  useEffect(() => {
    fetchExercises();
  }, [fetchExercises]);

  return { exercises: exerciseList, loading, error, refetch: fetchExercises };
}

// Hook to get all exercises for exercise picker
export type PickerExercise = {
  id: string;
  name: string;
  equipment: string;
  primaryMuscle: string;
  isCustom: boolean;
};

const exerciseColumns = {
  id: exercises.id,
  name: exercises.name,
  equipment: exercises.equipment,
  primaryMuscle: exercises.primaryMuscle,
  isCustom: exercises.isCustom,
};

export function useAllExercises() {
  const [exerciseList, setExerciseList] = useState<PickerExercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const refetch = useCallback(async () => {
    try {
      const result = await db
        .select(exerciseColumns)
        .from(exercises)
        .orderBy(exercises.primaryMuscle, exercises.name);
      setExerciseList(result);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to fetch exercises'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  /** Show a just-created exercise straight away, before the refetch lands. */
  const addLocal = useCallback((exercise: PickerExercise) => {
    setExerciseList(prev => (prev.some(e => e.id === exercise.id) ? prev : [...prev, exercise]));
  }, []);

  return { exercises: exerciseList, loading, error, refetch, addLocal };
}

/** Thrown when the exercise can't be created; the message is safe to show. */
export class CustomExerciseError extends Error {}

/**
 * Create your own exercise. Validates again against a fresh read of the database
 * (never trusts the form), then inserts it synchronously. Returns the new row.
 */
export function createCustomExercise(input: CustomExerciseInput): PickerExercise {
  const existing = db.select(exerciseColumns).from(exercises).all();
  const result = validateCustomExercise(input, existing);
  if (!result.ok) throw new CustomExerciseError(result.message);
  const row: PickerExercise = {
    id: `custom-${Crypto.randomUUID()}`,
    ...result.value,
    isCustom: true,
  };
  db.insert(exercises)
    .values({ ...row, secondaryMuscles: null })
    .run();
  return row;
}

// Hook for database mutations (create, update, delete)
export function useWorkoutMutations() {
  // Create a new workout split
  async function createWorkoutSplit(name: string, description?: string): Promise<string> {
    const id = 'split-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11);
    await db.insert(workoutSplits).values({
      id,
      name,
      description: description ?? null,
      createdAt: new Date(),
    });
    return id;
  }

  // Create a template within a split
  async function createWorkoutTemplate(
    splitId: string,
    name: string,
    type: string,
    orderIndex: number,
    dayOfWeek?: number
  ): Promise<string> {
    const id = 'template-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11);
    await db.insert(workoutTemplates).values({
      id,
      splitId,
      name,
      type,
      orderIndex,
      dayOfWeek: dayOfWeek ?? null,
      createdAt: new Date(),
    });
    return id;
  }

  // Add exercise to template with optional rep/set targets
  async function addTemplateExercise(
    templateId: string,
    exerciseId: string,
    orderIndex: number,
    targetSets: number | null = null,
    targetRepMin: number | null = null,
    targetRepMax: number | null = null
  ): Promise<void> {
    const id = 'texercise-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11);
    await db.insert(templateExercises).values({
      id,
      templateId,
      exerciseId,
      orderIndex,
      targetSets,
      targetRepMin,
      targetRepMax,
    });
  }

  // Delete a split and its templates (cascading delete)
  async function deleteWorkoutSplit(splitId: string): Promise<void> {
    db.transaction((tx) => {
      // First, get all templates belonging to this split
      const templatesInSplit = tx
        .select({ id: workoutTemplates.id })
        .from(workoutTemplates)
        .where(eq(workoutTemplates.splitId, splitId))
        .all();

      const templateIds = templatesInSplit.map(t => t.id);

      // Delete all template exercises for these templates
      if (templateIds.length > 0) {
        tx.update(workoutSessions).set({ templateId: null }).where(inArray(workoutSessions.templateId, templateIds)).run();
        tx
          .delete(templateExercises)
          .where(inArray(templateExercises.templateId, templateIds)).run();
      }

      // Delete all templates belonging to the split
      tx
        .delete(workoutTemplates)
        .where(eq(workoutTemplates.splitId, splitId)).run();

      // Finally, delete the split itself
      tx
        .delete(workoutSplits)
        .where(eq(workoutSplits.id, splitId)).run();
    });
  }

  // Delete a single workout template
  async function deleteWorkoutTemplate(templateId: string): Promise<void> {
    db.transaction((tx) => {
      tx.update(workoutSessions).set({ templateId: null }).where(eq(workoutSessions.templateId, templateId)).run();
      // Delete all template exercises for this template
      tx
        .delete(templateExercises)
        .where(eq(templateExercises.templateId, templateId)).run();

      // Delete the template itself
      tx
        .delete(workoutTemplates)
        .where(eq(workoutTemplates.id, templateId)).run();
    });
  }

  // Create a full split with workout days and exercises in a single transaction
  type WorkoutDayInput = {
    id: string;
    dayOfWeek: number;
    suffix: string;
    displayName: string;
  };

  type ExerciseInput = {
    exerciseId: string;
    restSeconds?: number | null;
    targetSets?: number | null;
    targetRepMin?: number | null;
    targetRepMax?: number | null;
  };

  async function createFullSplit(
    splitName: string,
    splitDescription: string | undefined,
    workoutDays: WorkoutDayInput[],
    dayExercises: Map<string, ExerciseInput[]>
  ): Promise<string> {
    const splitId = 'split-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11);

    db.transaction((tx) => {
      // Create the split
      tx.insert(workoutSplits).values({
        id: splitId,
        name: splitName,
        description: splitDescription ?? null,
        createdAt: new Date(),
      }).run();

      // Create templates for each workout day
      for (let i = 0; i < workoutDays.length; i++) {
        const day = workoutDays[i];
        const templateId = 'template-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11) + '-' + i;

        tx.insert(workoutTemplates).values({
          id: templateId,
          splitId,
          name: day.displayName,
          type: 'custom',
          orderIndex: i,
          dayOfWeek: day.dayOfWeek,
          createdAt: new Date(),
        }).run();

        // Add exercises for this template
        const exercisesForDay = dayExercises.get(day.id) || [];
        for (let j = 0; j < exercisesForDay.length; j++) {
          const exercise = exercisesForDay[j];
          const exerciseTemplateId = 'texercise-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11) + '-' + i + '-' + j;

          tx.insert(templateExercises).values({
            id: exerciseTemplateId,
            templateId,
            exerciseId: exercise.exerciseId,
            orderIndex: j,
            restSeconds: exercise.restSeconds ?? null,
            targetSets: exercise.targetSets ?? null,
            targetRepMin: exercise.targetRepMin ?? null,
            targetRepMax: exercise.targetRepMax ?? null,
          }).run();
        }
      }
    });

    return splitId;
  }

  // Replace all exercises in a template (batch delete + insert in a transaction)
  async function replaceTemplateExercises(
    templateId: string,
    newExercises: Array<{ exerciseId: string } & Partial<TemplateTargets>>
  ): Promise<void> {
    db.transaction((tx) => {
      // Delete all existing exercises for this template
      tx
        .delete(templateExercises)
        .where(eq(templateExercises.templateId, templateId)).run();

      // Insert new exercises with correct orderIndex
      for (let i = 0; i < newExercises.length; i++) {
        const exercise = newExercises[i];
        const id = 'texercise-' + Date.now() + '-' + Math.random().toString(36).substring(2, 11) + '-' + i;
        tx.insert(templateExercises).values({
          id,
          templateId,
          exerciseId: exercise.exerciseId,
          orderIndex: i,
          restSeconds: exercise.restSeconds ?? null,
          // Keep the targets: progression ("ready to increase") reads targetRepMax
          targetSets: exercise.targetSets ?? null,
          targetRepMin: exercise.targetRepMin ?? null,
          targetRepMax: exercise.targetRepMax ?? null,
        }).run();
      }
    });
  }

  return {
    createWorkoutSplit,
    createWorkoutTemplate,
    addTemplateExercise,
    deleteWorkoutSplit,
    deleteWorkoutTemplate,
    createFullSplit,
    replaceTemplateExercises,
  };
}
