# Insights: use the latest session (v1.3.2)

Found while preparing the Insights redesign: `useProgressiveOverload` grouped an exercise's set logs by session in the order SQLite returned them (insertion order, oldest first) and then treated the first group as "last session". Seeded data showed Bench Press at 77.5 kg (three weeks old) instead of 82.5 kg.

## Fix
Pure `groupSetsBySessionNewestFirst` sorts by session `completedAt` desc, then `setNumber`, before grouping. Covered by `hooks/__tests__/groupSetsBySession.test.ts`.

## Follow-up (feature/readable-log)
`determineStatus` ignores weight increases, so a lift that goes up in weight with fewer reps reads "Maintaining".
- `targetRepMax` comes from the first matching template row (`.find`); if an exercise is in several templates with different targets, the choice depends on row order.
