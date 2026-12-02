# Muscle filter, History day order, compact set boxes (v1.14.0)

Three small usability fixes raised by the owner on 2 Dec 2026.

## 1. Muscle filter in Add Exercise
**Problem:** the picker lists about 200 exercises under muscle headers, and the only way to narrow it is to search.

**Requirements:**
- A row of chips under the search box that scrolls sideways: All, then each muscle that has exercises.
  - Muscles appear in `MUSCLE_LABELS` order.
  - Unknown muscles (from a restored backup) come after them, A to Z.
- Choosing a muscle shows only exercises with that primary muscle.
  - Tapping it again, or All, clears the filter.
- The filter combines with search.
- When nothing matches, show "No back exercises" or "No back exercises match "xyz"" above the Create row.
- Creating an exercise while a muscle is chosen fills in that muscle.
- Each opening of the sheet starts on All.
- Accessibility: the chips are radios in a group labelled "Filter by muscle".

## 2. History: Monday to Sunday inside each week
**Problem:** sessions were listed newest first inside a week, so Tuesday sat above Monday.

**Requirements:**
- Weeks stay newest first.
- Sessions inside a week run in ascending time order (Monday first).
- Two sessions on the same day stay in time order.
- The change is only in `groupSessionsByWeek`. The query is unchanged.

## 3. Compact set boxes
**Problem:** the weight and reps boxes were 44 pt tall, stretched across the row and used 20 pt digits, which took far more space than needed. Strong uses much smaller boxes.

**Owner's decision:** Strong-style compact, with no Previous column. The rest timer row is unchanged.

**Requirements:**
- Boxes are 32 pt tall, fill their column up to 88 pt wide (about 72 to 80 pt on most phones) and are centred, so they stay under the KG and REPS headers. Digits are 17 pt.
- The row is 44 pt tall (the tap minimum) with 6 pt padding around the boxes. `hitSlop` doesn't work here because SwipeableRow clips its children.
- The log button is 32 pt and the logged badge 28 pt.
- Open and logged rows are both 44 pt tall (52 before), so a row doesn't jump when it's logged.
- The red border for a missing value is kept.

## 4. A clear Edit button on the Workout tab
**Problem:** to change Thursday's session on a Wednesday, the owner tapped the workout row, which starts it. The editor was only reachable through a small grey pencil icon they didn't notice.

**Owner's decision:** replace the pencil with a text button that says "Edit", styled like History's "Edit Sets" (body, semibold, tint colour, 44 pt tall). Tapping the row still starts the workout; a preview-before-start screen is parked.

## Acceptance
- Unit tests cover:
  - the chip options and their order;
  - filtering and clearing;
  - filter plus search;
  - the muscle filled in on Create;
  - the reset when the sheet reopens;
  - the History order within and across weeks.
- Check on the phone: the set rows look compact and line up, and tapping just outside a box still focuses it.
