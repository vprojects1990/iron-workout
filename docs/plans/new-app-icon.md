# New app icon (v1.14.1)

**Problem:** the icon was a Material-blue ring with a white check. It used a colour that isn't in the brand, and on the home screen it read as a to-do app.

**Owner's decision:** a flat coral (#E94560) barbell, seen side-on, on Ink Navy (#1A1A2E). The owner generated it in Gemini; the first prompt's abstract "plate with a ruled line" was rejected because it didn't read as training.

## Requirements
- Redraw the Gemini image as clean geometry (the JPEG had compression noise), with the same proportions: a bar, then a large plate, a small plate and an end cap each side, all with rounded corners.
- It must still read as a barbell at 29 pt.
- One script (`scripts/generate-icons.mjs`, `npm run icons`) writes `logo.svg` and all the PNGs:
  - `icon.png`: 1024, opaque;
  - `icon-dark.png` and `icon-tinted.png`: iOS 18;
  - `adaptive-icon.png`: Android, the mark at 72% so it fits the safe zone;
  - `splash-icon.png`;
  - `favicon.png`.
- The splash and Android adaptive icon backgrounds are Ink Navy.

## Acceptance
- On the phone, the home screen shows the barbell in the light, dark and tinted styles, and the launch screen is navy with the coral barbell.
