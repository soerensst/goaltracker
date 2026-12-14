# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

**Goaltracker** — Fitness-Tracking-Webapp (German UI). Vanilla HTML/CSS/JS, no build tools, no framework. Persists locally via `localStorage`, optionally syncs to Firebase (auth + Firestore) for multi-device + social features.

Core domain: **Double Progression** — when all sets hit `repMax`, weight auto-increments next session; when all sets fall under `repMin`, weight drops; otherwise target +1 rep on same weight. Logic lives in `suggestNext()` in [app.js](app.js).

## Running locally

There is no build step. The entire app loads from `index.html`.

**Auth-free testing**: open `index.html` directly (`open index.html`). Phase 1 (catalog, plans, workouts, body map, weight tracking, recovery warnings, streak) works fully offline.

**Auth + cloud sync testing**: must serve over HTTP — Google OAuth refuses `file://`. Two gotchas on this machine:

1. macOS TCC blocks HTTP servers from reading `~/Desktop`. The fix used during development:
   ```bash
   cp /Users/sorenstenger/Desktop/Claude/Goaltracker/* /tmp/goaltracker-test/
   ruby -run -e httpd /tmp/goaltracker-test -p 8765
   ```
2. `localhost` is in Firebase's authorized domains by default; deployed URLs (e.g. Netlify) must be added manually in Firebase Console → Authentication → Settings → Authorized domains.

Python's `http.server` fails with `PermissionError` on this system — use Ruby's webrick.

## Deploying

Live deploy is on Netlify (drag-and-drop folder upload at https://app.netlify.com/drop). [firebase.json](firebase.json) and [.firebaserc](.firebaserc) are configured for `firebase deploy --only hosting` if Firebase CLI gets installed later — public dir is `.`, ignores `firestore.rules`/`.claude/**`. After deploy, the new URL must be added to Firebase Console as an authorized auth domain or login fails silently.

Firestore rules live in [firestore.rules](firestore.rules) but Firebase reads rules from the Console, not the file. Deploy happens by pasting the file contents into the Firebase Console rules editor (or via `firebase deploy --only firestore:rules`).

## Architecture

### Script load order (matters — globals)
Every module attaches its public surface to `window` via `if (typeof window !== 'undefined')`. Order in [index.html](index.html):
1. Firebase SDK CDN (compat) — provides `firebase` global
2. `firebase-config.js` — exposes `FIREBASE_CONFIG`, `initFirebase()`
3. `exercises.js` — exposes `MUSCLE_GROUPS`, `RECOVERY_HOURS`, `EXERCISES`, `searchExercises`
4. `exercise-categories.js` — exposes `EXERCISE_CATEGORIES`, `categoryForExercise`
5. `body-map.js` — exposes `buildBodyMap({ highlights, onSelect })`
6. `cloud.js` — exposes `cloud`, `cloudStart`, `googleSignIn`, `setUsername`, `schedulePush`, `buildHallOfFame`, etc.
7. `app.js` — wires everything; defines `init()` on `DOMContentLoaded`

Re-ordering breaks at startup. `app.js` references globals from all earlier files.

### State + persistence
Single mutable `state` object in [app.js](app.js) holds `plans`, `sessions`, `bodyWeights`, `activeSession`, `currentView`, `ui`. The `save()` function is the **single sync gateway**: it writes to localStorage (key `goaltracker.v2`) AND calls `schedulePush()` (debounced 1.5s) for cloud sync. Always go through `save()` after mutating `state`.

`load()` reads `goaltracker.v2` and falls back to legacy `goaltracker.v1`. Migration is implicit (additive fields default to undefined).

### View routing
No router library. `state.currentView` is a string; `render()` is a switch on it that builds DOM into `#view-root`. `navigate(view, params)` updates state, toggles bottom-nav active class, and re-renders. View functions follow the pattern `render<Name>(root)` and append children directly. Modals use `showModal(title, builder)` which renders a bottom-sheet into `#modal-root`.

### DOM construction
Every UI is built with the `el(tag, attrs, ...children)` helper at the top of [app.js](app.js) — no template strings, no JSX. Event handlers are passed as `onclick: fn` properties (it auto-binds `addEventListener`). When extending UI, follow this pattern; do not introduce template strings.

### Exercise catalog vs categories
- **`exercises.js`** is the user-facing catalog: 242 atomic exercises, each `{ id, name, muscle, secondary[], equipment, unilateral }`. Picker filters by primary or secondary muscle. Tagged `equipment: 'gym80'` for Gym80 machines (gets purple tag in UI).
- **`exercise-categories.js`** is the *movement pattern* taxonomy used for Hall of Fame ranking — 38 groupings via name-regex (e.g. all "Bankdrücken" + "Chest Press" variants → category `bench_press`). When friends compete, they're compared within these movement categories, not by exact exercise.
- `categoryForExercise(ex)` is the bridge — order in `EXERCISE_CATEGORIES` matters (more specific patterns first; `incline_press` precedes `bench_press` because the regex for the latter would otherwise swallow incline variants).

### Workout entries (data shape)
Each workout `entry` carries the `exerciseId` and an array of `sets`. For unilateral exercises, sets store both `repsLeft` and `repsRight`; the canonical `reps` field is set to the weaker side (`Math.min(L, R)`) so progression logic still works without branching. See `workoutExerciseCard()` in [app.js](app.js).

### Recovery warnings
`getMusclesTrainedSince(hours)` walks recent sessions, maps each completed exercise to its primary + secondary muscles via `findExerciseInPlans()`, returns most-recent-timestamp per muscle. `recoveryWarningsFor(planExercises)` cross-references against `RECOVERY_HOURS` (per-muscle defaults like 48h chest/back, 36h arms, 24h calves/abs). Warnings show on plan cards (yellow border) and as a `confirm()` prompt before `startWorkout()`.

The body map ([body-map.js](body-map.js)) consumes the same data via the `highlights` parameter to color muscle SVG paths green (today), yellow (still recovering), or orange (recent but recovered).

### Cloud sync (optional)
[cloud.js](cloud.js) gracefully no-ops when `firebase-config.js` still has placeholder values — `initFirebase()` returns false and `cloud.enabled` stays false. The Profile sheet, Hall of Fame, and Friends views all check `cloud.enabled` and `cloud.user` to decide what to show.

Sync model is **last-write-wins** on a single document `users/{uid}/data/main` (whole `state` blob). On login, `pullCloudData()` compares `updatedAt` against `localStorage.goaltracker.lastWrite`; cloud-newer overwrites local. After every `save()`, `schedulePush()` debounces 1.5s and pushes plus recomputes `users/{uid}/publicStats/{categoryId}` (max weight + 90-day progress per movement category) for the Hall of Fame.

### Friend system
Friendship docs use a deterministic pair-ID (`[uidA, uidB].sort().join('_')`) so both users write to the same doc. `pending` requires the recipient (not creator) to flip to `accepted` — enforced in [firestore.rules](firestore.rules). Link-based add (`?friend=<uid>`) bypasses pending and creates `accepted` directly because both clicks (sender shares + recipient opens) constitute consent.

Username uniqueness is atomic via a Firestore transaction over `usernames/{lowername}` — old name is freed and new reserved in the same transaction.

### Auth callbacks
`cloud.js` calls `onAuthChange()`, `onProfileChange()`, `onFriendsChange()` if those functions exist. `app.js` defines them as re-render triggers for the relevant views. Adding new auth-reactive views means hooking into one of these.

## Key files

- [app.js](app.js) — state + all views + routing (~1900 lines, single file by design)
- [exercises.js](exercises.js) — catalog data
- [exercise-categories.js](exercise-categories.js) — Hall of Fame categorization
- [body-map.js](body-map.js) — interactive SVG anatomy
- [cloud.js](cloud.js) — Firebase auth + sync + social
- [firebase-config.js](firebase-config.js) — config + lazy `initFirebase()`
- [firestore.rules](firestore.rules) — security rules (paste into Firebase Console)
- [styles.css](styles.css) — mobile-first, dark theme, CSS variables for theming
