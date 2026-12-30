import { suggestNextWeight } from '@/utils/progression';
import type { ExerciseProgress } from '@/hooks/useProgressiveOverload';
import { convertWeight, type WeightUnit } from '@/hooks/useSettings';
import { describeProgress, type ProgressTone } from '@/components/insights/describeProgress';

/**
 * The Workout tab's "Next up" section: which of the next session's lifts to show, and the one
 * line about each. The status label and colour come from Insights (describeProgress), so the two
 * screens always agree; only the short line and the order are specific to this section.
 */

export type NextUpKind = 'add-weight' | 'stalled' | 'progressing' | 'holding';

export type NextUpRow = {
  exerciseId: string;
  name: string;
  kind: NextUpKind;
  /** From Insights: "Add weight", "Stalled", "Progressing" or "Holding". */
  label: string;
  /** e.g. "70 × 8 · 3 sessions at 70 kg". */
  detail: string;
  /** The same for VoiceOver, without symbols: "70 kg for 8 reps, 3 sessions at 70 kg". */
  spoken: string;
  tone: ProgressTone;
  trend?: number[];
  targetWeight?: string;
  lastSet?: string;
};

const ORDER: Record<NextUpKind, number> = { 'add-weight': 0, stalled: 1, progressing: 2, holding: 3 };

function kindOf(p: ExerciseProgress): NextUpKind {
  if (p.readyToIncrease) return 'add-weight';
  if (p.status === 'stalled') return 'stalled';
  if (p.status === 'progressing') return 'progressing';
  return 'holding';
}

/** A weight in the display unit, without stray decimals (lbs are stored to 3 decimals of kg). */
function w(kg: number, unit: WeightUnit): string {
  return String(Math.round(convertWeight(kg, unit) * 100) / 100);
}

export function describeNextUp(p: ExerciseProgress, unit: WeightUnit): NextUpRow | null {
  if (p.currentWeight === null) return null;
  const kind = kindOf(p);
  const { label, tone } = describeProgress(p, unit);
  const weight = `${w(p.currentWeight, unit)} ${unit}`;
  const firstReps = p.lastSessionReps[0];
  const top = firstReps !== undefined ? `${w(p.currentWeight, unit)} × ${firstReps}` : weight;
  const topSpoken = firstReps !== undefined ? `${weight} for ${firstReps} reps` : weight;
  const target = p.targetRepMax ?? 12;
  const next = kind === 'add-weight' ? suggestNextWeight(p.currentWeight, p.equipment, unit, p.exerciseId) : null;
  const why =
    kind === 'add-weight'
      ? next
        ? `${target} reps on every set · next ${next.display} ${unit}`
        : `${target} reps on every set`
      : kind === 'stalled'
        ? `${p.sessionsAtCurrentWeight} sessions at ${weight}`
        : kind === 'progressing'
          ? p.previousWeight !== null && p.currentWeight > p.previousWeight
            ? `up from ${w(p.previousWeight, unit)} ${unit}`
            : 'more reps than last time'
          : // Holding covers same, fewer reps and a lighter session: say only what's certain
            p.sessionsAtCurrentWeight > 1
            ? `${p.sessionsAtCurrentWeight} sessions at ${weight}`
            : 'first session at this weight';
  return {
    exerciseId: p.exerciseId,
    name: p.exerciseName,
    trend: p.weightTrend,
    kind,
    label,
    detail: `${top} · ${why}`,
    ...(next ? { targetWeight: `${next.display} ${unit}`, lastSet: top } : {}),
    spoken: `${topSpoken}, ${why}`,
    tone,
  };
}

/**
 * The rows to show, most useful first: add weight, stalled, progressing, then holding if there's
 * room. A lift logged only once says nothing yet, unless it already hit the top of its range.
 * Keeps the session's own order within each kind.
 */
export function pickNextUpRows(progress: readonly ExerciseProgress[], unit: WeightUnit, max = 4): NextUpRow[] {
  return progress
    .filter(p => p.currentWeight !== null && (p.sourceWorkouts.length >= 2 || p.readyToIncrease))
    .map((p, i) => ({ row: describeNextUp(p, unit), i }))
    .filter((x): x is { row: NextUpRow; i: number } => x.row !== null)
    .sort((a, b) => ORDER[a.row.kind] - ORDER[b.row.kind] || a.i - b.i)
    .slice(0, max)
    .map(x => x.row);
}
