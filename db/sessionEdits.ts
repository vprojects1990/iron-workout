import { and, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { templateExercises, setLogs, workoutSessions, type SetLog } from '@/db/schema';
import type { SessionDiff } from '@/utils/sessionEdit';

type Transactor = Pick<typeof db, 'transaction'>;

/**
 * Apply edits to a finished workout's sets in one synchronous transaction: any failure rolls
 * everything back (Drizzle's expo-sqlite transactions must not be async; `.run()` only).
 */
export function applySessionDiff(sessionId: string, diff: SessionDiff, database: Transactor = db): void {
  database.transaction(tx => {
    if (diff.deletes.length > 0) {
      // Scoped to this session too, so a wrong diff can never touch another workout
      tx.delete(setLogs).where(and(eq(setLogs.sessionId, sessionId), inArray(setLogs.id, diff.deletes))).run();
    }
    for (const u of diff.updates) {
      tx.update(setLogs).set({ setNumber: u.setNumber, weight: u.weight, reps: u.reps }).where(and(eq(setLogs.sessionId, sessionId), eq(setLogs.id, u.id))).run();
    }
    diff.inserts.forEach((s, i) => {
      tx.insert(setLogs)
        .values({
          id: `set-${Date.now()}-${s.setNumber}-${i}-${Math.random().toString(36).substring(2, 9)}`,
          sessionId,
          exerciseId: s.exerciseId,
          setNumber: s.setNumber,
          reps: s.reps,
          weight: s.weight,
          restSeconds: null,
        })
        .run();
    });
  });
}

/**
 * Apply a set removal from a workout in progress in one synchronous transaction: delete the
 * removed set's row (if it was logged), then give each moved row its new number. Both are by
 * row id and scoped to the session, so another card of the same exercise is never touched.
 * Returns the deleted row as it was saved (rest time included), so Undo can put it back exactly.
 */
export function applySetRemoval(
  sessionId: string,
  deleteId: string | null,
  renumber: readonly { id: string; setNumber: number }[],
  database: Transactor = db
): SetLog | null {
  return database.transaction(tx => {
    const removed = deleteId
      ? tx.delete(setLogs).where(and(eq(setLogs.sessionId, sessionId), eq(setLogs.id, deleteId))).returning().all()
      : [];
    for (const r of renumber) {
      tx.update(setLogs).set({ setNumber: r.setNumber }).where(and(eq(setLogs.sessionId, sessionId), eq(setLogs.id, r.id))).run();
    }
    return removed[0] ?? null;
  });
}

/**
 * Undo a set removal in one synchronous transaction: put the deleted row back unchanged (if
 * there was one) and give the moved rows their old numbers. The row must belong to this session,
 * and must be the one applySetRemoval returned: it is inserted as given.
 */
export function applySetRestore(
  sessionId: string,
  row: SetLog | null,
  renumber: readonly { id: string; setNumber: number }[],
  database: Transactor = db
): void {
  if (row && row.sessionId !== sessionId) throw new Error('set belongs to another workout');
  database.transaction(tx => {
    if (row) tx.insert(setLogs).values(row).run();
    for (const r of renumber) {
      tx.update(setLogs).set({ setNumber: r.setNumber }).where(and(eq(setLogs.sessionId, sessionId), eq(setLogs.id, r.id))).run();
    }
  });
}

/**
 * Correct a logged set's weight (kg) and reps during a workout, in one synchronous transaction.
 * By row id and scoped to the session, like applySetRemoval.
 */
export function applySetUpdate(
  sessionId: string,
  setId: string,
  weight: number,
  reps: number,
  database: Transactor = db
): void {
  database.transaction(tx => {
    const result = tx
      .update(setLogs)
      .set({ weight, reps })
      .where(and(eq(setLogs.sessionId, sessionId), eq(setLogs.id, setId)))
      .run() as { changes?: number } | undefined;
    // No matching row would otherwise look like success while the screen shows the new values
    if (result?.changes === 0) throw new Error('applySetUpdate: set not found');
  });
}

/**
 * Set a logged set's effort rating and/or warm-up flag during a workout. Synchronous, by row id
 * and scoped to the session, like applySetUpdate.
 */
export function applySetMeta(
  sessionId: string,
  setId: string,
  meta: { rir?: number | null; isWarmup?: boolean },
  database: Transactor = db
): void {
  const values: { rir?: number | null; isWarmup?: boolean } = {};
  if (meta.rir !== undefined) values.rir = meta.rir;
  if (meta.isWarmup !== undefined) values.isWarmup = meta.isWarmup;
  if (Object.keys(values).length === 0) return;
  database.transaction(tx => {
    const result = tx
      .update(setLogs)
      .set(values)
      .where(and(eq(setLogs.sessionId, sessionId), eq(setLogs.id, setId)))
      .run() as { changes?: number } | undefined;
    if (result?.changes === 0) throw new Error('applySetMeta: set not found');
  });
}

/** Save the exercises swapped in a workout in progress (an empty map clears the column). */
export function applyExerciseSwaps(
  sessionId: string,
  swaps: Record<string, string>,
  database: Pick<typeof db, 'update'> = db
): void {
  const value = Object.keys(swaps).length > 0 ? JSON.stringify(swaps) : null;
  database.update(workoutSessions).set({ exerciseSwaps: value }).where(eq(workoutSessions.id, sessionId)).run();
}

/**
 * Save the shape of a workout in progress (contexts/sessionState.ts). Only an unfinished session
 * is written, so a save that lands after Finish can't leave a shape on a finished workout.
 */
export function applySessionState(
  sessionId: string,
  state: string | null,
  database: Pick<typeof db, 'update'> = db
): void {
  database
    .update(workoutSessions)
    .set({ sessionState: state })
    .where(and(eq(workoutSessions.id, sessionId), isNull(workoutSessions.completedAt)))
    .run();
}

/**
 * Delete a removed exercise card's logged sets from a workout in progress, by row id and scoped
 * to the session (another card of the same exercise keeps its sets).
 */
export function applyExerciseRemoval(
  sessionId: string,
  setIds: readonly string[],
  database: Pick<typeof db, 'delete'> = db
): void {
  if (setIds.length === 0) return;
  database.delete(setLogs).where(and(eq(setLogs.sessionId, sessionId), inArray(setLogs.id, [...setIds]))).run();
}

// Only change the selected day. Keep slot order, targets, rest and all historic logs.
export function replacePlannedLift(
  sessionId: string, templateId: string, slotId: string, from: string, to: string,
  swaps: Record<string, string>, sessionState: string, database: Transactor = db,
) {
  database.transaction(tx => {
    const rows = tx.select().from(templateExercises).where(eq(templateExercises.templateId, templateId)).all();
    if (!rows.some(r => r.id === slotId && r.exerciseId === from) ||
        rows.some(r => r.id !== slotId && r.exerciseId === to)) {
      throw new Error('Workout plan changed or contains the replacement');
    }
    const result = tx.update(workoutSessions).set({
      sessionState, exerciseSwaps: Object.keys(swaps).length ? JSON.stringify(swaps) : null,
    }).where(and(eq(workoutSessions.id, sessionId), eq(workoutSessions.templateId, templateId),
      isNull(workoutSessions.completedAt))).run();
    if (result.changes !== 1) throw new Error('Session is no longer active');
    tx.update(templateExercises).set({ exerciseId: to }).where(eq(templateExercises.id, slotId)).run();
  });
}
