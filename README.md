# ShuttleScore

A production-quality, offline-first **courtside badminton scorer & BWF rules academy** built with vanilla HTML, CSS, and JavaScript (ES modules). Zero dependencies, zero CDNs, zero external APIs.

## Features

- **BWF Scoring Engine (`js/engine.js`)** — Pure logic, event-sourced (`config + events`), zero DOM/storage dependencies.
  - Default **Best of 3 to 15** (effective 4 January 2027): win by 2 from 14–14, sudden-death cap at 20–20 (21 wins), 60 s interval only for the first side to reach 8.
  - **Classic 3 × 21**: win by 2 from 20–20, cap 30, interval at 11.
  - **Casual formats**: 1 × 21, 3 × 11 (cap 15), 5 × 21.
  - Full **doubles rotation**: partners swap courts only when winning a point on their own serve; on service over, nobody moves; pick starting server and receiver for each new game.
- **Courtside UI (`js/ui.js`)** — One-handed 48 px+ tap pads, Undo/Redo, Let, Server Fault, Swap Ends, `-1` (replays current game), 400 ms double-tap guard, Umpire Mode, live interval countdowns, autosave & resume, Web Speech API umpire voice, haptics, wake lock, match insights chart, PNG result sharing, and searchable/exportable/importable history.
- **Rules Academy (`js/rules.js`, `js/demos.js`)** — Plain-language BWF rules with `New 4 Jan 2027` badges, interactive Singles/Doubles court dimensions, data-driven SVG rule & fault animations (`0.25×`–`1.5×`, freeze-frame highlight & stamp, compare toggle), and **Spot the Fault** quiz mode.
- **PWA Offline Support (`sw.js`, `manifest.webmanifest`)** — Versioned cache with relative paths (works under GitHub Pages subpaths like `username.github.io/repo/`). Shows an **Update** banner when a new version is available — never reloads automatically during a match.

## Project Structure

```text
index.html
manifest.webmanifest
sw.js
package.json
css/
  tokens.css
  app.css
js/
  engine.js
  storage.js
  audio.js
  rules.js
  demos.js
  ui.js
icons/
  icon-192.png
  icon-512.png
  apple-touch-icon.png
tests/
  engine.test.js
```

## Run Locally

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080` in your browser.

## Run Unit Tests

Requires Node.js 18+ (built-in test runner):

```bash
npm test
# or
node --test tests/engine.test.js
```

## Deploy to GitHub Pages (main branch, root folder)

1. Push this repository to a **public** GitHub repository (e.g. `https://github.com/<username>/shuttlescore`).
2. On GitHub, go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, branch `main`, folder `/ (root)`, and click **Save**.
4. Wait ~1 minute for GitHub Pages to publish `https://<username>.github.io/<repo>/`.
5. On every future deploy, bump `CACHE_VERSION` inside `sw.js` so installed phones receive the **Update** banner cleanly without interrupting a match.

## Add to Home Screen (Phone Install)

### Android (Chrome)
1. Open the live HTTPS link in Chrome.
2. Tap the **⋮** menu (top right).
3. Tap **Add to Home screen** or **Install app**.
4. Confirm **Install**. ShuttleScore launches full-screen and works offline.

### iPhone (Safari)
1. Open the live HTTPS link in Safari.
2. Tap the **Share** icon (square with upward arrow).
3. Scroll down and tap **Add to Home Screen**.
4. Tap **Add**. ShuttleScore launches full-screen from your Home Screen and works offline.
