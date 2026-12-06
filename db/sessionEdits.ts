import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { setLogs, workoutSessions } from '@/db/schema';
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
 */
export function applySetRemoval(
  sessionId: string,
  deleteId: string | null,
  renumber: readonly { id: string; setNumber: number }[],
  database: Transactor = db
): void {
  database.transaction(tx => {
    if (deleteId) {
      tx.delete(setLogs).where(and(eq(setLogs.sessionId, sessionId), eq(setLogs.id, deleteId))).run();
    }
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
