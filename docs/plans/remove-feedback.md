# Remove the feedback screen (v1.4.1)

The owner confirmed the app is personal-use only and the feedback screen is no longer needed (PRODUCT.md Principle 4).

## Changes
- Delete `app/feedback.tsx` and its modal route in `app/_layout.tsx`.
- Remove the Settings "Support" section.
- Photo-library permission string mentions meal photos only.
- README: drop the feedback bullet and the App Store beta line.

## Not changed here
The separate `workout-tracker-api` Vercel project still exposes `POST /api/feedback`, which creates GitHub issues without authentication. Taking that deployment down (and revoking its GitHub token) is for the owner to do.
