# ShuttleScore

A production-quality, offline-first **courtside badminton scorer, tournament manager & 3D BWF rules academy** built with vanilla HTML, CSS, and JavaScript (ES modules). Zero dependencies, zero CDNs, zero external APIs.

**Live App:** https://madhukar126.github.io/shuttlescore/

## Features

- **BWF Scoring Engine (`js/engine.js`)** — Pure logic, event-sourced (`config + events`), zero DOM/storage dependencies.
  - Default **Best of 3 to 15** (effective 4 January 2027): win by 2 from 14–14, sudden-death cap at 20–20 (21 wins), 60 s interval only for the first side to reach 8.
  - **Classic 3 × 21**, **1 × 21**, **1 × 15**, **3 × 11 (cap 15)**, and **5 × 21**.
  - Full **doubles rotation**: Game 1+ first server/receiver picker; partners swap only when winning on their own serve.
  - **Misconduct Cards (`Yellow`, `Red`, `Black`)**, **Retire / Walkover**, Undo/Redo, Let, Fault, Swap Ends, and `-1` (replays current game).
- **Courtside UI & Broadcast Animations (`js/ui.js`, `css/app.css`)** — Phone-first side-by-side score pads, tap ripples, `+1` floating bursts, 3D spring score flips, flying shuttle arc on service over, broadcast ribbon toasts, confetti burst, **Virtual Toss**, **Clock Pause/Resume**, **Bluetooth Clicker Keys** (`VolumeUp`/`VolumeDown`/`PageUp`/`PageDown`), **TV Spectator Mode**, **Hands-Free Voice Scoring**, **Umpire Voice & Haptics**, **Wake Lock**, **Rematch**, **Share PNG Result**, **Shareable `#result=` Link**, **Multi-Court Switcher (up to 4 courts)**, and **5 Languages** (`English`, `Hindi`, `Kannada`, `Tamil`, `Malay`).
- **Tournament Manager (`js/tournament.js`)** — **Singles (`3–12`, zero back-to-back for `5+`)**, **Rotating Doubles (`4–12`, exact 5-player schedule)**, and **Fixed-Team Doubles**, **Elo Seeding**, **Saved Club Rosters** (Save/Load/Delete), **Multi-Game Bo3 Edit Modal**, **Knockout Finals Bracket** (Semis + 3rd Place + Grand Final with auto-advance), **Share Standings PNG**, **Print/PDF Sheet**, and **Shuttle Cost Splitter**.
- **3D Rules Academy (`js/rules.js`, `js/demos3d.js`)** — Plain-language BWF rules (`New 4 Jan 2027` badges), offline **Fuzzy Scenario Q&A**, interactive **11-clip 3D Canvas Video Engine** (drag to orbit 360°, camera presets, `0.25×`–`1.5×`, auto-freeze toggle, compare Legal/Fault, keyboard shortcuts), and adaptive **Spot the Fault** quiz with daily streak tracking.
- **History, Analytics & Backups (`js/storage.js`, `js/insights.js`)** — Match filters (mode/date/search), **Club Leaderboard**, **Rivalry Card**, **Player Profile + SVG Elo Trend Chart**, **CSV Export**, **JSON Export/Import**, and **Full Backup & Restore** (all data in one validated file).
- **Offline PWA (`sw.js`, `manifest.webmanifest`)** — Versioned cache (`shuttlescore-v2.1.0`), relative subpath URLs, long-press app shortcuts, and non-disruptive **Update** banner.

## Project Structure

```text
index.html
manifest.webmanifest
sw.js
package.json
.github/workflows/ci.yml
css/
  tokens.css
  app.css
js/
  engine.js
  storage.js
  audio.js
  rules.js
  demos3d.js
  insights.js
  tournament.js
  i18n.js
  ui.js
icons/
  icon-192.png
  icon-512.png
  apple-touch-icon.png
tests/
  engine.test.js
  tournament.test.js
  insights.test.js
  storage.test.js
  rules.test.js
```

## Run Locally & Test

```bash
npm run serve   # http://localhost:8080
npm run check   # syntax check all ES modules + sw.js
npm test        # run full Node built-in test suite
```

## Deploy to GitHub Pages

1. Push to branch `main` (root folder `/`).
2. Enable **Settings → Pages → Deploy from branch `main` / `(root)`**.
3. Bump `CACHE_VERSION` inside `sw.js` on every release so phones receive the **Update** banner cleanly.

## Add to Home Screen

- **Android (Chrome):** Open https://madhukar126.github.io/shuttlescore/ → **⋮** → **Add to Home screen** / **Install app** → **Install**.
- **iPhone (Safari):** Open https://madhukar126.github.io/shuttlescore/ → **Share** → **Add to Home Screen** → **Add**.
