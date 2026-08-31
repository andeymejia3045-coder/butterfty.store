# Momentum

A personal discipline operating system. Habit tracker, Life Score, XP and levels,
streaks, calendar, analytics, goals and a daily journal — installable on a phone,
working offline, with every byte of data stored on the device.

Single user. No accounts, no login, no server, no analytics, no network calls.

---

## Install it on your phone

1. Open the app URL in Chrome (Android) or Safari (iOS).
2. Android: menu → **Install app** / **Add to Home screen**.
   iOS: Share → **Add to Home Screen**.
3. Launch it from the home screen. It opens standalone, without browser chrome,
   and keeps working with no connection.

The first launch seeds seven starter habits and a five-screen setup. Everything
seeded is editable and deletable.

---

## Run it locally

No dependencies to install — the project has **zero runtime dependencies** and
builds with the TypeScript compiler alone.

```bash
npm run build     # tsc → dist/ + regenerates the service-worker precache list
npm run serve     # http://localhost:4173
npm run verify    # typecheck + 254 tests + build
```

| Script      | What it does                                              |
| ----------- | --------------------------------------------------------- |
| `build`     | Compiles `src/` to `dist/` and rebuilds `precache-manifest.js` |
| `typecheck` | `tsc --noEmit` under `strict` + `noUncheckedIndexedAccess` |
| `test`      | Compiles and runs the Node test suite                     |
| `serve`     | Static server with PWA-correct headers                    |
| `icons`     | Regenerates the PNG app icons                             |
| `verify`    | typecheck → test → build                                   |

`dist/` and `precache-manifest.js` are committed on purpose: the app is served as
static files with no build step on the host.

---

## A note on the stack

The brief asked for React + Vite + Tailwind + Recharts + date-fns + lucide-react.
The environment this was built in had **no access to any package registry** —
every host was blocked by the network proxy — so `npm install` and `vite build`
were impossible, and shipping unverifiable code was the worse option.

It is therefore built with **zero runtime dependencies**, which kept it fully
compilable, runnable and testable:

| Asked for      | Built with                                                        |
| -------------- | ----------------------------------------------------------------- |
| React          | A typed DOM builder (`utils/dom.ts`) + a small store/subscribe layer |
| Vite           | `tsc` emitting native ES modules — no bundler needed               |
| Tailwind       | A hand-written token-based CSS system (`styles/`)                  |
| Recharts       | Hand-written SVG charts (`lib/charts.ts`)                          |
| date-fns       | Timezone-safe local-date utilities (`utils/date.ts`)               |
| lucide-react   | A hand-authored 24×24 stroke icon set (`lib/icons.ts`)             |
| IndexedDB, PWA | As specified                                                       |

Total shipped payload: ~50 small ES modules and three stylesheets. No fonts, no
images beyond the generated icons, no third-party code at all.

---

## Architecture

```
src/
  types/       Domain model (Habit, HabitCompletion, Category, DailyEntry,
               Goal, XpEvent, UserProfile, AppSettings) — strict, no `any`
  utils/       date (local YYYY-MM-DD keys), format, id, dom, feedback
  lib/
    calc/      All the maths: schedule, progress/Life Score, streaks,
               scores (Discipline, Momentum), xp (levels, ranks, bonuses)
    engine.ts  ProgressEngine — memoising facade over lib/calc
    charts.ts  SVG ring, bars, line, year heatmap
    icons.ts   Icon set
    insights.ts / missions.ts   Rule engines (no AI, no network)
  db/
    schema.ts      Object stores + versioned migrations
    idb.ts         Promise wrapper; falls back to memory if storage is blocked
    repository.ts  Typed CRUD — the only module that knows about stores
    backup.ts      Export + strict import validation
  data/        First-run categories, demo habits, emoji sets
  state/       store.ts — one snapshot, one engine, subscribe/notify
  hooks/       useHabits, useProgress, useJournal, useGoals, useSettings, …
  components/  Reusable UI (habit card, sheets, toasts, forms, nav, charts)
  pages/       today, habits, progress, calendar, goals, profile, settings,
               onboarding
  app/         router, theme, app shell + error boundary
```

Data flows one way: **hook → store → repository → IndexedDB**. No component
touches the database, and no page computes a streak on its own.

---

## The numbers, precisely

Every formula is deterministic and documented next to its implementation.

**Life Score (0–100, per day)** — `lib/calc/progress.ts`
For each habit scheduled that day, `r = clamp(value / target, 0, 1)` with
difficulty weight `w` (easy 1, normal 1.5, hard 2, extreme 2.5):

```
Category score  Sc = Σ(r·w) / Σ(w)
Life Score      LS = Σ(Wc·Sc) / Σ(Wc) × 100      (Wc = category weight)
```

Only categories with habits scheduled that day participate, so a rest day never
dilutes the score.

**Discipline Score (0–100, long term)** — `lib/calc/scores.ts`

```
DS = round(100 × (0.35·r7 + 0.35·r30 + 0.20·min(streak/30, 1) + 0.10·rAll))
```

Recent behaviour dominates, a month is weighted as heavily as a week so one good
week cannot fake it, and the streak bonus is capped.

**Momentum** — `delta = r(last 7 days) − r(previous 7 days)`
`≤ −0.15` Falling · `≤ −0.05` Low · `< 0.05` Stable · `< 0.15` Strong · else
Unstoppable. Two consecutive weeks at ≥ 90% are Unstoppable by definition.

**Levels** — `lib/calc/xp.ts`
XP from level *n* to *n+1* is `500 + 100·(n−1)`, so cumulative
`T(n) = 50·(n−1)·(n+8)` → 0, 500, 1 100, 1 800, 2 600 … Inverted in closed form,
so the curve never runs out and no level table is hardcoded.

**Ranks** — Rookie 1 · Focused 5 · Disciplined 10 · Relentless 18 · Elite 28 ·
Machine 40 · Unstoppable 55. Cosmetic only; they feed no calculation.

**XP bonuses** — Perfect Day +50, 7 consecutive perfect days +200, 30 +1000.
Awarded bonuses are recorded on the day's entry, so they can never be paid twice
— not on re-render, not after undo, not after an import. Breaking a perfect day
revokes its bonus.

**Streaks** — recomputed from history, never stored, so they cannot desynchronise.
Today is a grace day: an unfinished habit does not show a broken streak. Days
with nothing scheduled are neutral — they neither extend nor break a streak.
A "Successful Day" needs ≥ 80% of scheduled habits (configurable, 50–100%).

---

## Dates

A "day" is always a **local** calendar day encoded `YYYY-MM-DD`. `toISOString()`
is never used to derive one, because it converts to UTC and can shift the date.
All conversions go through `new Date(year, monthIndex, day)` in
`utils/date.ts`, and the test suite round-trips all 365 days of a year to prove
there is no drift. Audit fields (`createdAt`, `updatedAt`, `at`) use full ISO
timestamps.

---

## Verification

`npm run verify` → strict typecheck, **254 assertions, 0 failures**, then build.

The suite covers date handling and DST/leap-year edges, scheduling (including
"X times per week" quotas and archived habits), the Life Score against
hand-computed values, habit and daily streaks (gaps, grace days, neutral days),
Discipline Score determinism, all five Momentum states, the level curve inverted
across 200 levels, and the whole store flow: logging, stepper XP, bonus grant /
revoke / re-grant, undo, habit CRUD, archive, delete, goals, journal, settings
clamping, reset, and an export → validate → import round trip including
malformed files and dangling references.

The UI was then driven in a real headless Chromium at 360, 390 and 430 px:

- onboarding → Today → habit completion → XP → Perfect Day celebration
- reload and full app restart with the server killed and the network offline
- every page checked for horizontal overflow (zero offenders) and clipped text
- create / edit / archive / restore / delete, search with focus retention,
  calendar day detail with retroactive logging, goals, journal, mood,
  theme switch, export bytes, import (valid and invalid), reset
- keyboard focus ring and `Enter` activation, `aria-pressed` correctness
- **zero console errors and zero page errors** across every screen

Bugs this found and fixed: calendar cells had no heat colour (the ramp only set
SVG `fill`, useless on an HTML button); two labels clipped at 360 px; the export
anchor used `display:none`, which Chromium will not download from; count habits
with large targets stepped by 1; the service worker only cached 1 of 50 modules,
so offline depended on the HTTP cache — now a build-time precache manifest
covers the whole module graph and versions the cache by content hash.

---

## Privacy

Everything lives in IndexedDB on the device. There are no accounts, no
telemetry, no third-party requests, and the service worker never touches user
data. The only way data leaves the device is the backup file you export
yourself — which is also the only backup, so use **Settings → Export data**.
Import validates a file completely before replacing anything and refuses
anything it does not fully understand.
