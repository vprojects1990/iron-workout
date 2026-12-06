# Workout home: hierarchy rework (v1.24.0)

## Goal
Give the Workout tab a clear hierarchy without changing its content. The owner rejected a swipeable
"Next up / Start something else" strip: it hid actions behind a swipe and left a dead area on the second card.

## Research
Comparable apps (Hevy, Strong, Boostcamp, Fitbod, Apple Fitness+, Future, Ladder, PureGym) share these patterns:
- One primary session up top, with its detail and Start button together (Boostcamp, Fitness+).
- The user's own library after it (Fitness+ active plan before saved plans; Hevy and Strong routine folders).
- Create actions as inline buttons by a section heading (Hevy "New Routine", Fitness+ "Build Your Own").
- An empty-workout row near the top (Hevy, Strong).
- Carousels are for discovery, never for the primary session.
- Progress on home is a light touch (streaks, ticks, week dots).

The gym-chain apps (PureGym) centre home on membership utilities, so they offered no workout hierarchy to borrow.

## Decisions (owner)
- Approved mock order: a time-of-day greeting with Settings, then the week line, then the hero, then "Start an empty workout", then "Your Splits" with "+ New Split", then the split groups.
- The "Workout" title is replaced by "Good morning" (5:00–11:59), "Good afternoon" (12:00–16:59) or "Good evening" (17:00–4:59), from the phone's local hour.
- The hero merges the Today card with Next up: the session, then "Lifts to push" (capped at 3) with See Insights, then Start or Resume Workout.
- The peek strip and its page dots are removed.

## Acceptance criteria
- The greeting matches the local time and is the screen's VoiceOver header.
- The hero shows at most 3 lifts, stalled and ready-to-add-weight lifts first. A lift opens its history, and See Insights opens Insights.
- The lifts appear only for the session the hero is about: today's start, the one in progress, or the next one once today is logged. They never appear on the setup card.
- "Start an empty workout" opens an empty workout from any state, including first run.
- "Your Splits" and "+ New Split" appear once a workout exists. New Split opens Create Split.
- Light and Dark Mode. Targets are 44 pt or larger. The only filled button is the hero's.
