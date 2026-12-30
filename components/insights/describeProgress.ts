import type { ExerciseProgress } from '@/hooks/useProgressiveOverload';
import { convertWeight, WeightUnit } from '@/hooks/useSettings';
import { suggestNextWeight } from '@/utils/progression';

export type ProgressTone = 'progress' | 'neutral' | 'attention';

export interface ProgressDescription {
  label: string;
  tone: ProgressTone;
  reason: string;
  /** e.g. "77.5 → 80 → 82.5 kg", or null when there is no logged data. */
  trend: string | null;
  needsAttention: boolean;
}

const fmt = (kg: number, unit: WeightUnit) => String(convertWeight(kg, unit));

/** Plain-language status for one exercise. Stalled is "attention" (amber), never an error colour. */
export function describeProgress(p: ExerciseProgress, unit: WeightUnit): ProgressDescription {
  const trend = p.weightTrend.length > 0
    ? `${p.weightTrend.map(w => fmt(w, unit)).join(' → ')} ${unit}`
    : null;

  if (p.currentWeight === null) {
    return { label: 'No data', tone: 'neutral', reason: 'Not logged yet.', trend: null, needsAttention: false };
  }

  const target = p.targetRepMax ?? 12;

  if (p.readyToIncrease) {
    const next = suggestNextWeight(p.currentWeight, p.equipment, unit, p.exerciseId);
    return {
      label: next ? 'Add weight' : 'Add reps',
      tone: 'progress',
      reason: next
        ? `Hit ${target} reps on every set at ${fmt(p.currentWeight, unit)} ${unit}. Next: ${next.display} ${unit}.`
        : `Hit ${target} reps on every set. Try one more rep next time.`,
      trend,
      needsAttention: true,
    };
  }

  if (p.status === 'stalled') {
    return {
      label: 'Stalled',
      tone: 'attention',
      reason: `${p.sessionsAtCurrentWeight} sessions at ${fmt(p.currentWeight, unit)} ${unit} without more reps. Try a lighter reset or a variation.`,
      trend,
      needsAttention: true,
    };
  }

  if (p.status === 'progressing') {
    const reason = p.previousWeight !== null && p.currentWeight > p.previousWeight
      ? `Up from ${fmt(p.previousWeight, unit)} ${unit} last time.`
      : 'More reps than last time.';
    return { label: 'Progressing', tone: 'progress', reason, trend, needsAttention: false };
  }

  const reason = p.sessionsAtCurrentWeight <= 1
    ? 'Same as last time or first session at this weight.'
    : `${p.sessionsAtCurrentWeight} sessions at this weight.`;
  return { label: 'Holding', tone: 'neutral', reason, trend, needsAttention: false };
}
