import { MUSCLE_LABELS } from '@/constants/Labels';
import type { InsightExercise, InsightSession, InsightSet } from './insights';

export function secondaryGroups(raw?: string | null): string[] {
  try {
    const groups = JSON.parse(raw ?? '[]');
    return Array.isArray(groups) ? groups.filter((g) => typeof g === 'string') : [];
  } catch {
    return [];
  }
}

export function muscleLoad(
  sessions: InsightSession[],
  sets: InsightSet[],
  exercises: Map<string, InsightExercise>,
) {
  const dates = new Map(sessions.map((s) => [s.id, s.completedAt]));
  const groups = new Map(
    Object.keys(MUSCLE_LABELS).map((id) => [
      id,
      {
        id,
        direct: 0,
        assisting: 0,
        latest: null as Date | null,
        recent: 0,
        rated: 0,
        hard: 0,
      },
    ]),
  );
  for (const set of sets) {
    const date = dates.get(set.sessionId);
    const ex = exercises.get(set.exerciseId);
    if (!date || !ex || !(set.reps > 0)) continue;
    for (const id of new Set([ex.primaryMuscle, ...(ex.secondary ?? [])])) {
      const g = groups.get(id);
      if (!g) continue;
      if (id === ex.primaryMuscle) g.direct++;
      else g.assisting++;
      if (!g.latest || date > g.latest) {
        g.latest = date;
        g.recent = g.rated = g.hard = 0;
      }
      if (+date === +g.latest) {
        g.recent++;
        if (set.rir != null) {
          g.rated++;
          if (set.rir <= 1) g.hard++;
        }
      }
    }
  }
  return [...groups.values()].sort((a, b) => b.direct - a.direct || b.assisting - a.assisting);
}

export function checkInKey(day: Date, last: Date | null) {
  return [
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    last?.toDateString() === day.toDateString() ? last.getTime() : 0,
  ].join('/');
}
