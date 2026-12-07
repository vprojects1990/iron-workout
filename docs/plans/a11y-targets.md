# Accessibility and tap targets (v1.28.0)

Release A of the whole-app UX audit (ui-ux-pro-max rules, 2026-12-07). High findings 1–6 and 10.

1. `Button`: `accessibilityRole="button"`, the title as its label (so it keeps its name while the spinner shows), and `accessibilityState` with disabled and busy.
2. `SegmentedControl`: the container has the `tabbar` role (iOS has no tab-list trait, and RN maps `tab`/`tablist` to nothing on iOS), so VoiceOver counts the segments. Each segment is a `button` with `selected` state and a full 44 pt Pressable, with the visible thumb drawn 2 pt inside.
3. Exercise options sheet: the overlay and sheet Pressables are `accessible={false}`, so the sheet isn't one element. It is `accessibilityViewIsModal` with escape-to-close, the title is a header, and Done is 16 pt from Remove Exercise.
4. Set row inputs: a 44 pt TextInput over a 32 pt box drawn behind it.
5. Mint contrast: logged set number in `successText`, checks on mint in `textOnLightFill`.
6. Rest countdown: new `restTimerText` token (#C0283F light, 5.2:1; #FF7A8F dark, 5.2:1). Controls are 8 pt apart.
10. Edit Split: the weekday pill has a 44 pt target. The day-name field is 44 pt tall, reaching into the row's padding with negative margins, so the rows don't grow.

Acceptance: VoiceOver reads buttons and tabs correctly and reaches every options-sheet control; the set-row boxes respond across the full row height; all the new colour pairs measure ≥ 4.5:1.
