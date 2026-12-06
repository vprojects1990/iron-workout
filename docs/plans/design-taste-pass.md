# Design-taste pass (v1.25.0)

## Goal
The owner ran the `design-taste-frontend-v1` skill against the app. That skill is written for the web, so only the rules that transfer to a native iOS app governed by DESIGN.md were adopted. The rest (Geist fonts, Phosphor icons, Tailwind, perpetual and magnetic motion, Bento grids, diffusion shadows, asymmetric layouts) conflicts with DESIGN.md and was rejected.

## Owner decisions
- Implement all seven fix groups.
- Move the fat macro off purple, to teal.

## Acceptance criteria
1. **Skeletons:** the first load of Workout, History, Insights, Nutrition, a lift's history and an active workout shows a layout-shaped skeleton. VoiceOver hears one "Loading". The skeleton is still under Reduce Motion.
2. **Empty states:** History and Insights have a "Start a Workout" button to the Workout tab. Nutrition has "Log a Meal" when the day can take meals. Food search with no results suggests a shorter name or manual entry. The template editor already has Add Exercise under its empty state, so it gets no extra button.
3. **Forms:**
   - The meal form has a label above each input, and its errors sit under the field they're about.
   - DayPicker shows a missing name inline.
   - The exercise picker shows name-rule errors under the name.
   - Save failures use specific alert titles, never "Error".
4. **Press feedback:** every Pressable shows a pressed state, except backdrops and scrims.
5. **Reduce Motion:**
   - usePressScale and Chip dim instead of scaling.
   - The SetInput tick fades instead of zooming.
6. **Colour:**
   - No `#FFF`/`#fff`/`#FFFFFF` outside constants; white on fills is `textOnFill`.
   - No purple or indigo anywhere: confetti, system purple/indigo and the unused muscle colours are gone.
   - Fat is `macroFat`.
   - The FAB shadow is removed, and the segmented thumb shadow is navy-tinted. `constants/Shadows.ts` is deleted.
7. **Numbers:** tabular figures on MealCard macros, the Nutrition weekly calories, the WeightInputPanel preview and the DaySelector dates.
