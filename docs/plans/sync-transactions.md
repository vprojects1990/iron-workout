# Synchronous Drizzle transactions (v1.5.1)

Found by the security review of v1.5.0: drizzle-orm 0.45.1's expo-sqlite `transaction()` (node_modules/drizzle-orm/expo-sqlite/session.js) runs `begin`, calls the callback, then `commit` synchronously. With an `async` callback it commits at the first `await`; the remaining statements run in autocommit and a rejection never triggers `rollback`.

## Fixed call sites
- `hooks/useWorkoutTemplates.ts`: deleteWorkoutSplit, deleteWorkoutTemplate, createFullSplit, replaceTemplateExercises
- `hooks/useWorkoutHistory.ts`: deleteWorkoutSession
(`utils/importData.ts` restoreBackup was written synchronously in v1.5.0.)

## Rule going forward
Transaction callbacks are plain (non-async) functions; reads use `.all()`/`.get()`, writes use `.run()`. Covered by `hooks/__tests__/syncTransactions.test.ts`, whose fake database rejects async callbacks.
