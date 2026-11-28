# Native finish (v1.5.0)

Source: Impeccable critiques (Settings P2 back chevron on a sheet, P2 no import; Create Split / Empty Workout P2 dead band under the sheet edge; Nutrition P2 ambiguous gear; 44 pt targets across screens).

## Requirements
1. Sheets use one iOS-style header: centred title, text actions in the tint, bold confirm, 44 pt targets (`components/ui/SheetHeader.tsx`).
2. Settings closes with Done; Restore from Backup sits under Export.
3. Restore: pick a JSON export, validate every row (`utils/importData.ts` `parseBackup`, unit-tested), confirm with a summary, replace data atomically, apply the restored theme. Blocked while a workout is active. Unknown exercises are skipped and counted. Photos are not restored.
4. Nutrition: "Targets" text button instead of a gear.
5. Remaining icon buttons in Edit Workout and New Split are 44 pt with labels.

## Dependency
`expo-document-picker` (installed with `npx expo install`, works in Expo Go).

## Verification
tsc clean; jest green (parseBackup); simulator light/dark of Settings, New Split, Nutrition.
