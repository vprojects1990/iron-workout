/**
 * Strong exercise names mapped to Iron Workout exercises.
 *
 * A string is a built-in exercise id from db/seed.ts. An object describes a custom exercise to
 * reuse (matched by name) or create. Keys are compared after trimming and lower-casing, so
 * "Rear Delt " and "rear delt" both match. Names that aren't listed fall back to a name match,
 * then to a custom exercise inferred from "Name (Equipment)".
 */
export type StrongCustomSpec = { name: string; primaryMuscle: string; equipment: string };
export type StrongMapEntry = string | StrongCustomSpec;

const custom = (name: string, primaryMuscle: string, equipment: string): StrongCustomSpec => ({ name, primaryMuscle, equipment });

export const STRONG_EXERCISE_MAP: Record<string, StrongMapEntry> = {
  // Chest
  'bench press (barbell)': 'bench-press-barbell',
  'bench press (smith machine)': custom('Smith Machine Bench Press', 'chest', 'machine'),
  'bench press - close grip (barbell)': 'close-grip-bench-press-chest',
  'incline bench press (barbell)': 'incline-bench-press-barbell',
  'incline bench press (cable)': 'incline-chest-press-cable',
  'incline bench press (dumbbell)': 'incline-bench-press-dumbbell',
  'incline chest fly (dumbbell)': 'incline-fly-dumbbell',
  'incline chest press (machine)': custom('Incline Chest Press Machine', 'chest', 'machine'),
  'chest press (machine)': 'chest-press-machine',
  'chest fly': custom('Chest Fly', 'chest', 'machine'),
  'chest fly (dumbbell)': 'chest-fly-dumbbell',
  'chest fly (band)': custom('Band Chest Fly', 'chest', 'bodyweight'),
  'chest adduction cables': 'cable-crossover',
  'chest dip (assisted)': custom('Assisted Chest Dip', 'chest', 'machine'),

  // Back
  'lat pulldown (cable)': 'lat-pulldown',
  'lat pulldown (single arm)': custom('Single Arm Lat Pulldown', 'back', 'cable'),
  't bar row': 't-bar-row',
  'seated row (cable)': 'seated-cable-row',
  'seated row (machine)': custom('Seated Row Machine', 'back', 'machine'),
  'seated wide-grip row (cable)': 'wide-grip-cable-row',
  'low row': custom('Low Row', 'back', 'machine'),
  'iso-lateral row (machine)': custom('Iso-Lateral Row', 'back', 'machine'),
  'bench row': custom('Bench Row', 'back', 'dumbbell'),
  'bent over row (dumbbell)': 'dumbbell-row',
  'bent over one arm row (dumbbell)': 'one-arm-row-dumbbell',
  'incline row (dumbbell)': 'incline-row-dumbbell',
  'back extension': custom('Back Extension', 'back', 'bodyweight'),
  'back extension (machine)': custom('Back Extension Machine', 'back', 'machine'),
  'shrug (dumbbell)': 'shrug-dumbbell',
  traps: custom('Traps', 'back', 'machine'),

  // Shoulders
  'shoulder press (machine)': custom('Shoulder Press Machine', 'shoulders', 'machine'),
  'shoulder press (plate loaded)': custom('Plate Loaded Shoulder Press', 'shoulders', 'machine'),
  'overhead press (dumbbell)': 'overhead-press-dumbbell',
  'overhead press (smith machine)': custom('Smith Machine Overhead Press', 'shoulders', 'machine'),
  'lateral raise (cable)': 'lateral-raise-cable',
  'lateral raise (dumbbell)': 'lateral-raise',
  'lateral raise (machine)': custom('Lateral Raise Machine', 'shoulders', 'machine'),
  'rear delt': custom('Rear Delt Machine', 'shoulders', 'machine'),
  'reverse fly (cable)': 'rear-delt-pull-cable',
  'reverse fly (dumbbell)': 'rear-delt-fly',
  'reverse fly (machine)': custom('Reverse Fly Machine', 'shoulders', 'machine'),
  'face pull (cable)': 'face-pull',
  'upright row (barbell)': 'upright-row-barbell',
  'y raise': custom('Y Raise', 'shoulders', 'dumbbell'),

  // Arms
  'bicep curl (barbell)': 'barbell-curl',
  'bicep curl (cable)': 'cable-curl',
  'bicep curl (machine)': custom('Bicep Curl Machine', 'biceps', 'machine'),
  'arm curl': custom('Arm Curl', 'biceps', 'machine'),
  'preacher curl (barbell)': 'preacher-curl',
  'preacher curl (machine)': custom('Preacher Curl Machine', 'biceps', 'machine'),
  'triceps extension': custom('Triceps Extension', 'triceps', 'cable'),
  'triceps extension (barbell)': 'overhead-extension-barbell',
  'triceps extension (cable)': 'overhead-extension-cable',
  'triceps extension (machine)': custom('Triceps Extension Machine', 'triceps', 'machine'),
  'skullcrusher (barbell)': 'skull-crusher',
  'triceps dip': 'tricep-dip',

  // Legs
  'squat (barbell)': 'squat-barbell',
  'hack squat': 'hack-squat',
  'leg press': 'leg-press',
  'leg extension (machine)': 'leg-extension',
  'unilateral leg extension': custom('Single Leg Extension', 'quads', 'machine'),
  'bulgarian split squat': 'bulgarian-split-squat',
  'bazooka split squat': custom('Bazooka Split Squat', 'quads', 'machine'),
  'seated leg curl (machine)': 'leg-curl-seated',
  'lying leg curl (machine)': 'leg-curl-lying',
  'stiff leg deadlift (barbell)': 'stiff-leg-deadlift',
  'hip thrust (barbell)': 'hip-thrust',
  'glute kickback (machine)': custom('Glute Kickback Machine', 'glutes', 'machine'),
  'hip abductor (machine)': custom('Hip Abductor', 'glutes', 'machine'),
  'hip adductor (machine)': custom('Hip Adductor', 'quads', 'machine'),
  'kettlebell swing': custom('Kettlebell Swing', 'glutes', 'dumbbell'),
  'standing calf raise (machine)': 'standing-calf-raise',
  'calf press on leg press': 'leg-press-calf-raise',

  // Core
  'ab crunch': 'crunch',
  'cable crunch': 'cable-crunch',
};
