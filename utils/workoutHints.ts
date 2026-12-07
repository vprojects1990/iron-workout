/**
 * One-time hints that teach the workout's hidden gestures in context, the first time each one
 * becomes useful. Pure: which hint to show and on which card, from what's been seen and the sets.
 */

/** The one-time workout hints, in the order they're taught. */
export type HintId = 'warmup' | 'edit-set' | 'swipe-delete';

/** Whether `id` is in the comma-separated list of hints already seen. */
export function hasSeenHint(hintsSeen: string, id: HintId): boolean {
  return hintsSeen.split(',').includes(id);
}

/** The list with `id` added (unchanged if it's already there). */
export function withHint(hintsSeen: string, id: HintId): string {
  if (hasSeenHint(hintsSeen, id)) return hintsSeen;
  return hintsSeen ? `${hintsSeen},${id}` : id;
}

type SetRow = { completed: boolean; dbSynced?: boolean };
type ExerciseRow = { id: string; sets: readonly SetRow[] };

export const HINT_TEXT: Record<HintId, string> = {
  warmup: 'Long-press a set number to mark it as a warm-up.',
  'edit-set': 'Tap a logged set to correct it.',
  'swipe-delete': 'Swipe a set left to delete it.',
};

/** Whether the tip applies to this card. */
const fits: Record<HintId, (e: ExerciseRow) => boolean> = {
  // A saved logged set to tap (a set still saving can't be corrected yet)
  'edit-set': e => e.sets.some(s => s.completed && s.dbSynced !== false),
  warmup: e => e.sets.some(s => !s.completed),
  // A card always keeps one set, so swiping needs two
  'swipe-delete': e => e.sets.length > 1,
};

/**
 * The tip to show now and the card it belongs on, or null. Order: correcting a logged set (once
 * one exists), then warm-ups, then deleting a set. One tip at a time, on the first card it fits,
 * preferring cards that aren't finished (`settled`) so it sits where you're working.
 */
export function pickHint<E extends ExerciseRow>(
  hintsSeen: string,
  exercises: readonly E[],
  settled: (e: E) => boolean = () => false
): { id: HintId; exerciseInstanceId: string } | null {
  const order: HintId[] = ['edit-set', 'warmup', 'swipe-delete'];
  for (const id of order) {
    if (hasSeenHint(hintsSeen, id)) continue;
    const candidates = exercises.filter(fits[id]);
    const card = candidates.find(e => !settled(e)) ?? candidates[0];
    if (card) return { id, exerciseInstanceId: card.id };
  }
  return null;
}
