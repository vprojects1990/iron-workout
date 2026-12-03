import type { WeightUnit } from '@/hooks/useSettings';

// Base set data used in UI components (SetInput, etc.)
export type SetData = {
  setNumber: number;
  reps: number | null;
  weight: number | null;
  completed: boolean;
};

// Extended set data used in ActiveWorkoutContext with DB sync tracking
export type ActiveSetData = SetData & {
  id: string;
  dbSynced: boolean;
};

export type ExerciseSettings = {
  restSecondsOverride: number | null;
  weightUnitOverride: WeightUnit | null;
};

export type WorkoutExercise = {
  id: string;
  exerciseId: string;
  name: string;
  equipment: string;
  sets: ActiveSetData[];
  settings: ExerciseSettings;
};

export type WorkoutHistoryItem = {
  id: string;
  templateName: string;
  completedAt: Date;
  durationSeconds: number;
  exerciseCount: number;
  totalSets: number;
  totalVolume: number;
  /** Exercises that set a PR in this session (History's rule: utils/historyRecords.ts). */
  prCount: number;
};

export type ExerciseDetail = {
  exerciseId: string;
  name: string;
  equipment: string;
  /** In set order; `isPR` marks the set that set the record (at most one). */
  sets: Array<{ reps: number; weight: number; isPR: boolean }>;
  maxWeight: number;
  isPR: boolean;
};
