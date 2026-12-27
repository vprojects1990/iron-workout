import type { InsightsData } from '@/hooks/useInsights';
import { buildExerciseHistory, type HistoryRow } from './exerciseHistory';
import { beats } from './records';

// Two three-session medians keep one unusually good or bad day from driving the verdict.
export function strengthTrend(values: number[]) {
  if (values.length < 6) return null;
  const median = (group: number[]) => group.sort((a, b) => a - b)[1]!;
  const change = 100 * (median(values.slice(-3)) / median(values.slice(-6, -3)) - 1);
  return {
    change: Number(change.toFixed(1)),
    label: change >= 2 ? 'Improving' : change <= -2 ? 'Declining' : 'Plateau',
  };
}

export function strengthDashboard(data: Pick<InsightsData, 'sessions' | 'sets' | 'exercises'>) {
  const sessions = new Map(data.sessions.map((s) => [s.id, s]));
  const groups = new Map<string, HistoryRow[]>();
  for (const set of data.sets) {
    const session = sessions.get(set.sessionId);
    if (!session || !(set.weight > 0 && set.reps > 0)) continue;
    const rows = groups.get(set.exerciseId) ?? [];
    rows.push({ ...set, completedAt: session.completedAt, templateName: session.templateName });
    groups.set(set.exerciseId, rows);
  }
  const timeline: { id: string; name: string; sessionId: string; date: Date; label: string; value: number }[] = [];
  const lifts = Array.from(groups, ([id, rows]) => {
    const name = data.exercises.get(id)?.name ?? 'Exercise';
    const history = buildExerciseHistory(rows);
    const best = { maxWeight: 0, maxE1rm: 0 };
    let weightDate = history[0]!.completedAt,
      estimateDate = weightDate,
      volumeDate = weightDate;
    let volume = 0;
    const estimates: number[] = [];
    for (const s of history) {
      const estimate = s.bestE1rm ?? 0;
      if (estimate) estimates.push(estimate);
      const kind = beats({ maxWeight: s.heaviest, maxE1rm: estimate }, best);
      if (s.isPR && kind)
        timeline.push({
          id,
          name,
          sessionId: s.sessionId,
          date: s.completedAt,
          label: kind === 'weight' ? 'Heaviest' : 'Est. 1RM',
          value: kind === 'weight' ? s.heaviest : estimate,
        });
      if (s.heaviest > best.maxWeight) {
        best.maxWeight = s.heaviest;
        weightDate = s.completedAt;
      }
      if (estimate > best.maxE1rm) {
        best.maxE1rm = estimate;
        estimateDate = s.completedAt;
      }
      for (const set of s.sets) {
        const work = set.weight * set.reps;
        if (work > volume) {
          volume = work;
          volumeDate = s.completedAt;
        }
      }
    }
    return {
      id,
      name,
      muscle: data.exercises.get(id)?.primaryMuscle ?? 'Other',
      history,
      ...best,
      weightDate,
      estimateDate,
      volume,
      volumeDate,
      trend: strengthTrend(estimates),
    };
  });
  return {
    lifts: lifts.sort(
      (a, b) =>
        +b.history[b.history.length - 1]!.completedAt - +a.history[a.history.length - 1]!.completedAt ||
        a.name.localeCompare(b.name),
    ),
    timeline: timeline.sort((a, b) => +b.date - +a.date),
  };
}
