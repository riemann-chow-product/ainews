# AINEWS · Codex reset calendar

An independent, static Chinese-language viewer for Codex reset announcements. The [calendar](https://riemann-chow-product.github.io/ainews/) runs on GitHub Pages without a build step or a backend.

## Features

- Browse dates in Beijing time with the mouse, touch, arrow keys or Page Up / Page Down.
- Share the selected date with a link such as [December 30](https://riemann-chow-product.github.io/ainews/?date=2026-12-30).
- View original source links and expand the latest post in English.
- Follow the system appearance or select the light or dark theme in the More menu.

## Data and scope

The interface is independently implemented using the [AIHOT reset page](https://aihot.news/codex-reset) as a visual reference. AINEWS is unaffiliated with AIHOT and OpenAI. Other products and news sections link to their respective pages on AIHOT. The GitHub link points to this repository.

The included records are a manually maintained snapshot, not a live feed. Dates, post references and the review timestamp are in `records.js`. Post links point to [Tibo on X](https://x.com/thsottiaux). The reported receipt window links back to the account observation on AIHOT. The page requests the author's profile image from X and falls back to an initial if unavailable. No account credentials, analytics or AIHOT API calls are needed.

Update the date, time, event kind, source ID and optional scope in `records.js` when adding a verified event. Set `checkedAt` to the actual review time in UTC+8. The last 90 Beijing dates up to that time form the statistics window. Automatic resets and credit distributions are counted by distinct date, excluding forecasts and unknown methods. The median uses the earliest recorded time per reset date.

## Local development

Serve the repository root with `python3 -m http.server 8080 --bind 127.0.0.1` and open [localhost](http://127.0.0.1:8080/). Run the calendar tests with `node --test` on Node.js 22.7 or later.

GitHub Pages serves the root of `main`. The `codex-reset/` alias preserves search parameters and anchors.
