# APP.md — how the app is built (living document)

Update this file, including the changelog, with every code change.

## What it is
Single-file app: `index.html` (vanilla HTML/CSS/JS, no dependencies, no build).
Hosted on GitHub Pages from branch `main`, folder `/` → https://ahmedbalani.github.io/ahmed/
Modeled on samab1/big-gunz. Two programs, switched with the buttons at the top (choice saved in `lift5Prog`):
- **My 5-Day Plan** (`plan`): "Ahmed's 5-Day Muscle Plan" — push/pull/legs/upper/lower (intermediate lifter, full gym, goal: muscle).
- **Classic Split** (`classic`): the classic 5-day bodybuilding "bro split" — chest/back/shoulders/legs/arms, same as the PDF "Classic 5-Day Bodybuilding Split".

## Data model
- `PROGS` = {plan, classic} → {name, note, days, sched}. `PLAN_DAYS` (keys push/pull/legs/upper/lower), `CLASSIC_DAYS` (keys chest/back/shoulders/leg/arms — `leg`, not `legs`, so ids don't collide). `ALL_DAYS` = both; `DAYS`/`SCHED` = the current program.
- Each day = {k, t, sub, ex:[...]}. Each exercise from `X(name, sets, lo, hi, big, cue, feel, primary, secondary, extra)`.
  `lo–hi` = rep range (double progression), `big` = 2–3 min rest (else 60–90 s), `extra.bw` = bodyweight OK, `extra.ss` = superset, `extra.perLeg` = reps per leg.
- Exercise id = `day-slug(name)`. ⚠️ Renaming an exercise changes its id and orphans its log history.
- `VID` maps id → YouTube ID, embedded via youtube-nocookie iframe when the card is open. An exercise with no verified ID shows a YouTube search link (`.ytsearch`) instead.
- Muscle map: `BODY` path data (MIT © 2022 ELABBASSI Hicham, react-native-body-highlighter — see THIRD_PARTY_LICENSES.txt), `SLUGMAP`, `bodyMap()`.

## Screens and bottom bar (`view` saved in `lift5View`)
- Bottom bar (`.bnav`): **Today** (`food` → `#fview`, `renderFood()`), **Workout** (`lift` → `#wview`), **Exercises** (`lib` → `#xview`, `renderLib()`), **Progress** (`progress` → `#pview`, `renderProgress()`), and the round **+** (`data-fab`) that opens the Add food sheet. The page header only shows on Workout.
- Today layout (modeled on MyFitnessPal's Today screen, own design, no ads): day arrows + week strip (rings fill with calories vs goal; today dashed when empty) + logging-streak flame; Calories card (eaten / goal, left); Carbs · Fat · Protein card; Meals (one card per meal with **Log**, entries, "Copy yesterday"); Healthy habits (Water 8 × 8 oz cups; Exercise = sets ticked in the Workout tab that day); Weight (goal weight, trend tip); Notes (per day).
- Sheets (`fSheet`): `add` (search, barcode, Scan, recent, quick add) and `settings` (profile icon / "Set your daily targets").
- Exercises library (modeled on a handbook-style exercise screen, own art): `GROUPS` = muscle-group cards (Chest, Back, Legs, Glutes, Deltoids, Biceps, Triceps, Forearm, Abs) drawn from the MIT body diagram with that group's muscles highlighted (`figure()`, crop = `vb`). `LIB` = one entry per exercise name across both programs (ids merged for history). Search, ★ saved exercises (`lift5SavedEx`), equipment filter (`equipOf()` from the name). Tapping an exercise opens a sheet: sets × reps, cue, muscle map, video (or YouTube search), which program days use it, history + heaviest set.
- Stretching card (`STRETCHES`, 46 stretches; names from a stretching list the user shared, instructions written for this app): hold time, per side, cue, feel, muscles. List thumbnails = body diagram cropped to the stretched area (`stretchThumb()`). Detail: Mark done today (`lift5Stretched` { date: [names] }), ☆ save, muscle map, YouTube search link. "Stretch" equipment chip.
- Progress: last-7-days calorie bars with the goal line + average; bodyweight latest, goal, 7-day average, history.

## Food
- Targets (`targets()`): Mifflin-St Jeor BMR × activity (1.375 / 1.55 / 1.725) + goal (0 / +250 / +400 / −500 cal), rounded to 10.
  Protein 0.8 g per lb (inside the ISSN's 1.4–2.0 g/kg), fat 25% of calories, carbs = the rest. Own calorie/protein targets override.
- Bodyweight: one entry per day; trend = this 7-day average minus the previous 7-day average; tip if under 0.25 or over 0.75 lb/week.
- Search: USDA FoodData Central `/foods/search` (public domain; key in `lift5UsdaKey`, else `DEMO_KEY` = 50 lookups/day). Generic foods listed before branded. Values per 100 g; branded foods also get their serving size.
- Barcodes: Open Food Facts `/api/v2/product/{code}.json` (ODbL; no key; 15 lookups/min). Typed number, or camera in the iPhone app.
- Quick add: calories (+ optional protein/carbs/fat) per serving (`each: true`).
- Recent foods (`lift5Foods`, newest first, max 60) for one-tap re-logging.

## Storage (localStorage, this phone only)
- `lift5Logs`: { id: [{d:"YYYY-MM-DD", t:ms, s:[{w,r,ok}]}] } oldest first, max 60 sessions per exercise.
- `lift5Food`: { "YYYY-MM-DD": [{i, n, m(meal), a(amount text), k, p, c, f, t, key}] }. `lift5Weights`: { date: lb }. `lift5Profile`: {sex, age, ft, inch, act, plus, kcal, protein}. `lift5Foods`: recent foods. `lift5UsdaKey`. `lift5View`. `lift5Water`: { date: cups }. `lift5Notes`: { date: text }. Profile also has `gw` (goal weight).
- Backups (v2) = { logs, food: {days, weights, profile, foods, water, notes} }; restore adds missing food entries (by `i`) and weights.
- `lift5Day`: last tab. `lift5LastBackup`: date of last manual backup. `lift5LastAuto`: date of last iPhone-app auto-save.
- Backup = downloads a JSON file; Restore merges by date (newest edit wins).
- Reminder banner (`#bkwarn`) shows when there are logs, no recent auto-save, and no manual backup in 7+ days.
- iPhone app bridge (`window.webkit.messageHandlers.lift`): page sends `autosave` (debounced, after every log change), `ready` (on load, `empty` = no workout or food logs), `backup` (share sheet) and `scan` (camera). App calls `window.liftAutosaved()`, `window.liftRestore(json)` and `window.liftBarcode(code|null)`, and sets `window.liftCanScan = true` (builds with the scanner) so the page shows the Scan button.

## Videos
Every ID was verified with `https://noembed.com/embed?url=https://www.youtube.com/watch?v=<ID>` (real channel + embeddable). Verify any new ID the same way before shipping.

| Exercise | ID | Channel |
|---|---|---|
| Barbell bench press | gRVjAtPip0Y | Buff Dudes |
| Incline DB press | QEY2z5LtB9Y | Coach Yuliya |
| Seated DB shoulder press | WKEl69bIGus | All Strength Training |
| Cable lateral raise | qghfvzcoS2I | Horton Barbell |
| Cable fly | DjM_nYgRhjE | Gmzperformance |
| Rope pushdown / cable pushdown | vPeQu_L-1n0 | REP |
| Overhead cable triceps ext. | grtDyGNMjQ0 | ThriveTraining |
| Pull-up or lat pulldown | AKl1em_pH_c | Murrali Gurram |
| Barbell row | Lf4LUL3FeUM | JamesFit |
| Seated cable row | oFtfkSElE0s | Hammer Fitness |
| Face pull | eTCBSFlCJ_s | NASM |
| EZ-bar curl | SDFZBaJcTsU | Travis Tarrant |
| Incline DB curl | rAx_tf13V5k | Average To Jacked |
| Hammer curl | CFBZ4jN1CMI | NASM |
| Back squat | irA7MTz96ho | Kelly Matthews |
| Romanian deadlift | uhghy9pFIPY | E3 Rehab |
| Leg press | K5n2vg3oZa4 | Colossus Fitness |
| Leg curl | SbSNUXPRkc8 | PureGym |
| Leg extension | 4zOky6-n78I | J2FIT |
| Standing calf raise | ucy86plaufg | MenoMojo |
| Incline barbell press | BjGLs6KGWUc | NASM |
| Chest-supported row | wvWCXvlKBfg | PSP Petawawa Military Fitness |
| Machine chest press | B-zyH8OTlsg | Hammer Fitness |
| Neutral-grip lat pulldown | lmmShS3KLB4 | Matt Klingler |
| DB lateral raise | XPPfnSEATJA | NASM |
| Cable curl | u9XtfyqeJd4 | OriGym |
| Deadlift / trap-bar deadlift | dfYIApfWS5o | Horton Barbell |
| Bulgarian split squat | -4LVK1crLSw | Squat University |
| Hack squat | 73uIfCey0ww | Humber College Athletics |
| Seated leg curl | G5iP_YcDQdE | NASM |
| Hip thrust | S_uZP4UH6J0 | Mind Pump TV |
| Seated calf raise | smyXy_dhXo8 | Fitness Lab |
| Hanging leg raise | -LHetdLNhjI | Testosterone Nation |
| Dips (classic: Weighted Dips) | wjUmnZH528Y | Buff Dudes |
| Close-grip bench press (classic) | LJeqLAmJLfs | NASM |

Classic Split reuses the IDs above for the same lifts (Wide-Grip Lat Pulldown uses the pull-up/pulldown video). No verified video yet (search link shown): Pec Deck Fly, Straight-Arm Cable Pulldown, Seated Barbell Overhead Press, Reverse Pec Deck, Dumbbell Shrug, Walking Lunge, EZ-Bar Skull Crusher.

## Dev workflow
1. Edit `index.html`. 2. Extract the `<script>` body and run `node --check`, then `npm test` (Playwright, see below). 3. Bump the "updated" date in the footer. 4. Commit + push to `main` (Pages redeploys in ~1 min). 5. Update this file.

## iPhone app (`iOS/`)
- `iOS/Lift.xcodeproj` (Xcode 16+ format, folder-synced: every file in `iOS/Lift/` is included automatically).
- `LiftApp.swift`: SwiftUI + WKWebView. Loads `siteURL` (GitHub Pages); on failure loads bundled `iOS/Lift/index.html`
  via `loadHTMLString(baseURL: siteURL)` so localStorage (same origin) is shared. Inline video playback on.
  External links open in Safari/YouTube. Pull-to-refresh reloads.
- Backup bridge: `backup()` in the page posts `{type:"backup", name, json}` to `window.webkit.messageHandlers.lift`;
  Swift writes a temp file and shows the share sheet. In Safari it falls back to a normal download.
- Barcode scanner: VisionKit `DataScannerViewController` (EAN-13/8, UPC-E, Code 128), opened on the `scan` message. Camera permission text = `INFOPLIST_KEY_NSCameraUsageDescription` in the project. Needs a rebuild from Xcode.
- Bundle ID `com.ahmedbalani.lift`, free Personal Team signing (reinstall every 7 days). Steps in `iOS/README.md`.
- Keep `iOS/Lift/index.html` in sync with `index.html` when rebuilding.

## Tests (Playwright)
- `npm install` once, then `npx playwright install chromium webkit`.
- `npm test` serves the folder on :8080 and runs `tests/app.spec.js` on an iPhone 15 screen in Safari (WebKit) and Chrome.
- `npm run test:live` runs the same tests against https://ahmedbalani.github.io/ahmed/.
- `npm run report` opens the last HTML report (screenshots + traces of failures).
- Covers: Exercises library (cards, group list, detail, save, search, filter, history), Today screen layout, Log per meal, copy yesterday, water, exercise row, weight + notes, Progress chart, Food (targets math, USDA search + serving units, barcode lookup, quick add, past days, backups, Scan button bridge; food APIs are mocked), program switch (Classic Split days, separate logs, remembered), backup reminder, iPhone-app auto-save/restore bridge, offline copy (`iOS/Lift/index.html`) identical to `index.html`, 5 tabs load, no JS errors, every exercise 4 sets, every My 5-Day Plan exercise has a video, every card opens with 4 set rows/muscle map/video, logging + rest timer + reload persistence, add-weight tip, timer buttons, backup download, no sideways scroll.
- GitHub Actions (`.github/workflows/tests.yml`) runs them on every push to `main`, and every Monday also against the live site.
- `package.json`, `tests/`, `.github/` are dev-only; the app is still just `index.html`.

## Changelog
- **2026-11-17** — v1: 5-day split, per-set weight/rep logging with last-time prefill, add-weight tips (double progression), rest timer, muscle maps, embedded verified form videos, history + heaviest set, backup/restore.
- **2026-11-17** — iPhone app wrapper in `iOS/` (WKWebView, offline fallback, share-sheet backup, dumbbell icon). Page `backup()` now uses the native bridge when present.
- **2026-11-17b** — Every exercise is now 4 sets (user request). Footer stamp 2026-11-17b. Older logs with fewer sets just won't trigger the add-weight tip until a full 4-set session is logged.
- **2026-11-23** — Added Playwright tests + GitHub Actions. Fixed a bug they found: `pendingRender` was never declared, so leaving a weight/reps box threw an error every time. Footer stamp 2026-11-23. Synced the offline copy in `iOS/Lift/index.html`.
- **2026-11-23b** — Backup reminder banner after 7 days. iPhone app: auto-backup to Files → On My iPhone → Lift → Lift backups (latest + one per day, 30 days), auto-restore when storage is empty, offline copy refreshed from the live site on every load. Xcode 'recommended settings' applied (deployment target now Xcode's recommended; Personal Team saved in project). Test that `iOS/Lift/index.html` matches `index.html`.
- **2026-11-30** — Added the **Classic Split** (chest/back/shoulders/legs/arms, every exercise 4 sets) as a second program with a switch at the top; My 5-Day Plan and its logs are unchanged. Exercises without a verified video show a YouTube search link. Tests cover both programs. Footer stamp 2026-11-30. Synced `iOS/Lift/index.html`.
- **2026-11-30b** — Food tab: calorie/protein/carb/fat targets, USDA food search, barcode lookup (typed or camera), quick add, recent foods, meals, past days, bodyweight trend with lean-bulk tips. Food data goes into backups (v2). iPhone app: camera barcode scanner + camera permission (rebuild needed). Footer stamp 2026-11-30b. Synced `iOS/Lift/index.html`.
- **2026-11-30c** — Colors changed from orange to electric blue (accent `#4da3ff`, secondary `#2f6fb5`; muscle map, tips, chips, backup banner). App icon recolored to blue (shows after the next Xcode ▶ Run). Footer stamp 2026-11-30c. Synced `iOS/Lift/index.html`.
- **2026-11-30e** — Redesigned like MyFitnessPal's Today screen (own design, no ads): bottom bar Today / Workout / Progress + round + button; week strip with day rings and streak flame; Calories and Carbs·Fat·Protein cards; meal cards with Log buttons and Copy yesterday; Healthy habits (water, exercise); Weight with goal weight; daily Notes; Add food and Settings as bottom sheets; Progress screen with 7-day chart and weight history. Footer stamp 2026-11-30e. Synced `iOS/Lift/index.html`.
- **2026-11-30f** — New Exercises tab like a handbook screen: muscle-group cards with highlighted body figures, search, saved exercises, equipment filter, exercise detail sheets with videos and history. Footer stamp 2026-11-30f. Synced `iOS/Lift/index.html`.
- **2026-11-30g** — Stretching card in Exercises: 46 stretches with highlighted-muscle thumbnails, hold times, how-to steps, muscle maps, Mark done today, save, search and a Stretch filter. Added Neck to the muscle names. Footer stamp 2026-11-30g. Synced `iOS/Lift/index.html`.
