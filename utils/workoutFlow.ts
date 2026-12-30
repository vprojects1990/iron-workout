import type { WorkoutExercise } from '@/types/workout';

export function nextOpenSet(cards: WorkoutExercise[], from?: string) {
  const start = Math.max(0, cards.findIndex(card => card.id === from));
  for (let offset = 0; offset < cards.length; offset++) {
    const card = cards[(start + offset) % cards.length]!;
    const set = card.sets.find(row => !row.completed);
    if (set) return { cardId: card.id, setId: set.id };
  }
  return null;
}

// Allow 45 seconds of lifting per row. No rest after the last set.
export function remainingMinutes(cards: WorkoutExercise[], defaultRest: number, resting: number | null) {
  let seconds = Math.max(0, resting ?? 0);
  let lastRest: number | undefined;
  for (const card of cards) {
    for (const row of card.sets) {
      if (row.completed) continue;
      seconds += 45 + (lastRest ?? 0);
      lastRest = row.isWarmup ? 60 : card.settings.restSecondsOverride ?? defaultRest;
    }
  }
  return lastRest === undefined ? 0 : Math.ceil(seconds / 60);
}

export function moveRow<T>(rows: T[], from: number, to: number) {
  if (from === to || !rows[from] || to < 0 || to >= rows.length) return rows;
  const copy = rows.slice();
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}
