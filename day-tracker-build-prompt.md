# BUILD PROMPT — "Circadia" Daily Operating System

> Copy everything below the line into Claude Code / Cursor / v0 / Lovable as a single prompt.
> Sections marked `[EDIT]` are the only places you need to change anything later.

---

## 0. ROLE

You are a senior frontend engineer and design lead. Build a **single-user, offline-first daily operating system** — a habit and time tracker built around one fixed, aggressive schedule. This is not a generic todo app. It is a *day machine*: the schedule already exists, the app's job is to run it, nag when it slips, and show the truth at the end of the day.

Build it completely. No placeholders, no `// TODO`, no lorem ipsum, no stub components. Every screen described must work.

---

## 1. TECH STACK (non-negotiable)

| Layer | Choice | Notes |
|---|---|---|
| Build tool | **Vite** (`npm create vite@latest -- --template react`) | Plain JS template, not `react-ts`. |
| Framework | **React 18**, function components + hooks | **JavaScript only. No TypeScript.** All files `.jsx` / `.js`. No `.ts`, no `.tsx`, no type annotations, no `tsconfig.json`. |
| Routing | **React Router v6** (`createBrowserRouter`) | Single-page app. No SSR anywhere. |
| Styling | **Tailwind CSS** + CSS custom properties for the token layer | No component library. No shadcn defaults. |
| Animation | **GSAP 3 + ScrollTrigger** | Core motion engine. |
| Smooth scroll | **Lenis** (`lenis` package), wired to `ScrollTrigger.update()` via `gsap.ticker` | Must not fight ScrollTrigger. |
| State | **Redux Toolkit** (`configureStore`, `createSlice`) + **redux-persist** | Slices: `schedule`, `today`, `todos`, `settings`, `history`. Keep derived values in `createSelector` memoised selectors, never in state. |
| Storage | **IndexedDB via `idb-keyval`**, wired as a custom `redux-persist` storage engine | This is the source of truth. `localStorage` only for UI prefs (theme, last route). Data must survive refresh, offline, and browser restart. |
| Dates | **`date-fns`** + `date-fns-tz`, timezone pinned to `Asia/Kolkata` | Never use raw `Date` arithmetic across the 00:00 boundary. |
| Charts | **Hand-rolled SVG only** | No Recharts, no Chart.js, no D3 charts. See §5. |
| Notifications | Web Notifications API + `setTimeout` scheduler + audio cue | Graceful fallback to in-app toasts. |
| PWA | **`vite-plugin-pwa`** with `registerType: 'autoUpdate'`, installable, works offline | Wake Lock API on the Focus screen. |
| Code quality | **ESLint** (`eslint-plugin-react-hooks` on `error`) + **Prettier** | Since there's no compiler catching mistakes, the linter is the safety net — treat warnings as errors. |

Do **not** add a backend, auth, or database. Everything is local. Include a JSON export/import button so data is portable.

**Because this is plain JS, do these three things instead of relying on types:**
1. Document every shared object shape with a **JSDoc `@typedef`** in `src/models/types.js` (see §8) and reference it with `@param` / `@returns` on exported functions. Editors will still autocomplete.
2. Use **PropTypes** on every component that takes more than two props.
3. Write **runtime validators** for anything crossing an I/O boundary — JSON import, IndexedDB rehydration, the Aladhan API response. A malformed persisted blob must not white-screen the app; it should fall back to a fresh day and show a recoverable error.

---

## 2. THE CRITICAL DOMAIN CONCEPT: TWO LAYERS OF TIME

Most trackers get this wrong. This day has **two simultaneous layers** and the data model must reflect it:

**Layer 1 — Foreground blocks.** Sequential, non-overlapping, one active at a time. Sleep, gym, classes, meetings, focus sessions.

**Layer 2 — Background windows.** A long-running ambient container that *overlaps* foreground blocks. Specifically: **Office Work runs 18:00 → 02:00** as a background window. Inside it, foreground blocks (Bhaijan's work, dinner, Sana's class, Collab Stack) come and go. Office work is whatever fills the gaps, and it accrues its own logged hours independently.

The UI must render these as **two parallel lanes on the timeline** — a wide foreground lane and a thin, continuous background ribbon beneath it. A block that is foreground-active while inside a background window shows a subtle "layered" state.

---

## 3. THE SCHEDULE (seed data — hardcode this exactly)

**Class days** = Tuesday, Wednesday, Friday, Saturday.
**Non-class days** = Monday, Thursday, Sunday.

The "day" runs **05:30 → 02:00 next morning**. Treat 00:00–02:00 as belonging to the *previous* calendar day. This is the single most important date rule in the app — write one `getLogicalDay(datetime)` helper and use it everywhere.

### 3.1 Fixed daily timeline

| Time | Block | Category | Days | Duration |
|---|---|---|---|---|
| 02:00 – 05:30 | Core sleep | `sleep` | All | 3h 30m |
| 05:30 – 05:45 | Fajr namaz | `faith` | All | 15m |
| 05:45 – 06:00 | House clean + leave for gym | `home` | All | 15m |
| 06:00 – 08:30 | Gym | `body` | All | 2h 30m |
| 08:30 – 09:00 | Commute home | `transit` | All | 30m |
| 09:00 – 09:30 | Fresh up + breakfast | `home` | All | 30m |
| 09:30 – 10:30 | **Saif's class (teaching)** | `teaching` | Class days | 1h |
| 09:30 – 12:30 | Recovery sleep | `sleep` | Non-class days | 3h |
| 10:30 – 12:30 | Recovery sleep | `sleep` | Class days | 2h |
| 12:30 – 13:30 | Fresh up + light lunch | `home` | All | 1h |
| 13:30 – 14:30 | Job applications | `career` | All | 1h |
| 14:30 – 15:30 | Interview prep — block 1 | `career` | All | 1h |
| 15:30 – 16:00 | Event Management standup | `meeting` | All | 30m |
| 16:00 – 16:30 | JH internal standup | `meeting` | All | 30m |
| 16:30 – 17:30 | **LeetCode** | `career` | All | 1h |
| 17:30 – 18:00 | CIAM daily huddle | `meeting` | All | 30m |
| 18:00 – 20:30 | Bhaijan's work | `bhaijan` | All | 2h 30m |
| 20:30 – 21:30 | Dinner | `home` | All | 1h |
| 21:30 – 22:00 | Bhaijan's work (cont.) | `bhaijan` | All | 30m |
| 22:00 – 23:30 | Collab Stack (personal project) | `project` | All | 1h 30m |
| 23:30 – 00:30 | **Sana's class (teaching)** | `teaching` | Class days | 1h |
| 23:30 – 00:30 | Interview prep — block 2 | `career` | Non-class days | 1h |
| 00:30 – 01:00 | Collab Stack (cont.) | `project` | All | 30m |
| 01:00 – 02:00 | Office work (foreground catch-up) | `office` | All | 1h |

**Background window:** `18:00 – 02:00 — Office work` (`office`), overlapping everything in that span.

### 3.2 Daily quota targets (the app scores against these)

```json
{
  "sleep":    { "targetHours": 6.0,  "type": "weeklyAverage" },
  "gym":      { "targetHours": 2.5,  "type": "daily" },
  "leetcode": { "targetHours": 1.0,  "type": "daily" },
  "interviewPrep": { "targetHours": 2.0, "type": "daily", "note": "only 1h fits on class days" },
  "bhaijan":  { "targetHours": 3.0,  "type": "daily" },
  "project":  { "targetHours": 2.0,  "type": "daily" },
  "office":   { "targetHours": 4.0,  "type": "daily", "layer": "background" },
  "teaching": { "targetHours": 2.0,  "type": "daily", "days": ["Tue","Wed","Fri","Sat"] },
  "applications": { "targetHours": 1.0, "type": "daily" },
  "namaz":    { "targetCount": 5,    "type": "daily" }
}
```

### 3.3 Two known conflicts the app MUST surface (do not silently hide these)

1. **Sleep.** Class days give 5h 30m (3:30 + 2:00). Non-class days give 6h 30m (3:30 + 3:00). Weekly total = 41h 30m across 7 days = **5.93h/day average**. The 6h target is met *on a weekly average*, not daily. Build a **Sleep Debt Ledger**: running 7-day rolling balance in minutes, displayed as a signed number that goes red below −180 min.
2. **Interview prep.** 2h/day is requested but only 2h exists on non-class days (14:30 slot + 23:30 slot). On class days the 23:30 slot is Sana's class, so only **1h** fits. The app must show a persistent "Class-day shortfall: −1h interview prep" chip and offer a one-tap **Rebalance** action that proposes swapping the 13:30 applications hour into interview prep on class days.

---

## 4. FEATURES

### 4.1 Now Bar (fixed, always visible, top of viewport)
- Current block name, category color, and a **thin progress meter that drains left-to-right** as the block elapses.
- Live countdown to block end in tabular mono figures.
- "Next up" in smaller type with a countdown.
- If a background window is active, a second hairline ribbon under the bar showing office-work elapsed hours.
- Buttons: `Start` / `Pause` / `Done` / `Skip` / `+15 min`.
- Tapping the block name opens the Focus screen.

### 4.2 Timeline (main scroll surface)
- Vertical 24-hour timeline, **05:30 at the top, 02:00 at the bottom**, proportional to real duration (1 minute = a fixed px unit, min-height enforced for short blocks).
- A **live "now" line** — a glowing horizontal rule that moves down the timeline in real time and auto-scrolls into view on load.
- Past blocks: desaturated, with an outcome stamp (`done` / `partial` / `missed`).
- Background office window: a continuous vertical ribbon in a second lane on the left.
- Each block card expands on click to reveal its sub-todos, notes field, and actual-vs-planned time.

### 4.3 Focus screen (per block)
- Full-bleed, minimal, one job. Giant countdown, block name, sub-todo checklist.
- Pomodoro option (50/10) with a ring that depletes.
- Wake Lock so the screen doesn't sleep during a session.
- Logs actual start/end, so "planned 2h30, actual 2h05" is recorded.

### 4.4 Daily todos (the flexible layer)
- The fixed schedule is the skeleton; todos are the muscle. A todo has: title, category, estimated minutes, priority (`must` / `should` / `could`), and an optional pinned block.
- **Auto-fit:** an "Fit my todos" action that assigns unpinned todos into the day's remaining capacity by category match and priority, respecting background-window overlap. If a todo can't fit, it says so plainly: *"No room today — 45 min short. Move to tomorrow or drop a 'could'."*
- Unfinished `must` todos roll over automatically and are visibly marked as rolled (with a count: "rolled 3×").

### 4.5 Reminders (this is the point of the app)

Four escalating tiers. Each fires a Web Notification + an in-app toast + a distinct audio cue.

| Tier | Trigger | Behavior |
|---|---|---|
| **Nudge** | 10 min before any block starts | Quiet chime. "Gym in 10." |
| **Start** | At block start, if not marked started within 2 min | Louder. Notification with `Start` / `Snooze 5` actions. |
| **Drift** | Block is 25% past its end time and still unstarted or unfinished | Persistent notification, does not auto-dismiss. Shows knock-on effect: *"Bhaijan's work is 40 min over. Collab Stack now ends 00:10."* |
| **Breach** | A `must` quota will mathematically not be met with remaining time | Full-width red banner pinned under the Now Bar with the exact deficit and a `Rebalance` button. |

Additional fixed alarms: **01:45 wind-down**, **01:55 hard stop / phone down**, **05:25 pre-wake**, **05:30 Fajr**, **05:55 leave for gym**, **plus the four other namaz times** (fetch via Aladhan API for Mumbai, `method=1` Karachi/University of Islamic Sciences; cache the day's times in IndexedDB, fall back to hardcoded approximate times if offline).

Silence rules: no non-critical notifications during any `sleep` block or any `meeting` block. Only Breach-tier gets through.

### 4.6 Streaks & consistency
- Per-category streak counters (gym, namaz, leetcode, sleep-on-time, hard-stop-at-02:00).
- A streak breaks only on a `missed`, never on a `partial`.

---

## 5. THE MONITOR (the signature screen — get this right)

The user explicitly rejected pie charts and bar charts. **Do not build a pie chart. Do not build a bar chart. Do not build a donut with a number in the middle.** Build these four instead, all hand-rolled SVG, all animated.

### 5.1 The Day Dial `[SIGNATURE ELEMENT]`
A **24-hour radial clock dial**, not a pie chart — the distinction is that arc *position* encodes actual clock time, not proportion.

- One full circle = 24 hours, 05:30 at the top (12 o'clock position), running clockwise.
- Each scheduled block is an **arc segment** at its true angular position, thickness = category weight.
- **Completed** blocks render as a solid filled arc. **Partial** renders as a fractionally filled arc with a soft gradient terminus. **Missed** renders as a hollow dashed outline.
- A slowly rotating **hand** marks the current time.
- The arc colors follow a **time-of-day hue map** (see §6) so the ring visibly transitions ink → violet → amber → daylight → dusk → ink as your eye travels around it. The ring *looks like your day*.
- Hovering an arc lifts it 4px outward and reveals a mono tooltip: planned vs actual.
- On mount, arcs draw on with `stroke-dashoffset` animation, staggered clockwise from 05:30.

### 5.2 The Sleep Debt Ledger
A horizontal **signed area ribbon** across the last 30 days. Zero line in the middle. Surplus fills upward in cool teal, debt fills downward in a warm alarm hue. The area is a smooth `path` with a soft blur beneath it. A single mono number to the right shows the rolling balance: `−2h 45m`.

### 5.3 The Consistency Field
A **52-column × 7-row grid of vertical bars whose *height* encodes hours logged and whose *saturation* encodes completion ratio** — a year-at-a-glance field. Bars grow from a shared baseline with a stagger on scroll-in. This is deliberately not a heatmap of squares and not a bar chart of totals; it's a two-variable field.

### 5.4 The Load Braid
Three interwoven flowing bands across the last 14 days showing the balance between **Career** (leetcode + prep + applications), **Work** (office + bhaijan), and **Self** (gym + project + teaching). Bands widen and narrow with hours, weaving over and under. It shows *balance*, which no single chart does. Animate band widths with GSAP on scroll.

### 5.5 Headline stats (mono, oversized, no cards)
`Blocks completed today: 14/19` · `Hours logged: 11h 20m` · `Longest streak: gym, 23 days` · `Adherence: 82%`
Numbers count up on scroll-in using GSAP with a `snap: { innerText: 1 }`.

---

## 6. DESIGN DIRECTION

**Concept: a nocturnal instrument panel.** This is a day that starts before dawn and ends at 2 AM. The interface should feel like a well-machined cockpit read in low light, not a productivity SaaS dashboard.

### Palette — time-of-day hue map (use exactly these)
```css
--ink:      #0B0E1A;  /* base background — deep night */
--ink-2:    #141829;  /* raised surface */
--violet:   #4A3A7A;  /* pre-dawn, 02:00–05:30 blocks */
--amber:    #E2A33C;  /* dawn / Fajr / gym, 05:30–09:00 */
--bone:     #E8E3D6;  /* primary text, daylight blocks 09:00–17:00 */
--teal:     #2E9C88;  /* success, surplus, focus states */
--rust:     #C0533F;  /* breach, debt, missed */
--slate:    #6B7189;  /* secondary text, hairlines */
```
Do **not** introduce a cream background, and do **not** use `#D97757` or any terracotta accent.

### Typography
- **Display:** `Bricolage Grotesque` (variable) — used only for the Monitor headline numbers and screen titles. Tight tracking, weight 700–800.
- **Body/UI:** `Inter Tight`, 400/500.
- **Data:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` — **all times, countdowns, and durations use this, always**. A clock that shifts width while counting down is a bug.

### Structure
- Hairline dividers at `1px solid rgba(232,227,214,0.08)`, never boxes-in-boxes.
- Border radius: `4px` on interactive elements, `0` on timeline blocks. Blocks are time, and time is rectangular.
- Category is communicated by a **2px left rule** on each block in the category color, not by a filled background.
- Generous vertical rhythm; the timeline is meant to be scrolled through, not crammed.

---

## 7. MOTION SPEC (GSAP)

Register once at app root in `src/motion/SmoothScrollProvider.jsx`:
```js
gsap.registerPlugin(ScrollTrigger);
const lenis = new Lenis();
lenis.on('scroll', ScrollTrigger.update);
gsap.ticker.add((t) => lenis.raf(t * 1000));
gsap.ticker.lagSmoothing(0);
// cleanup: gsap.ticker.remove(raf); lenis.destroy(); ScrollTrigger.killAll();
```
Since this is an SPA, call `ScrollTrigger.refresh()` after every route transition once the new screen has painted, or scroll positions will be measured against the old layout.

Required motion, in priority order:
1. **Page-load orchestration** — a single `gsap.timeline()`: Now Bar drops in, timeline blocks stagger up 24px with opacity, now-line draws across, then auto-scrolls to current time. One coherent moment, not scattered fades.
2. **Timeline scroll-in** — `ScrollTrigger.batch()` on block cards, `start: 'top 88%'`, stagger 0.04, `once: true`.
3. **Day Dial draw-on** — `stroke-dashoffset` from full to 0, clockwise stagger, `ease: 'power2.out'`, triggered when 40% in view.
4. **Number count-ups** — GSAP with `snap`, only fire once.
5. **Now-line** — continuous, updated every 15s via `gsap.to` with `ease: 'none'` (never a jumpy re-render).
6. **Block state change** — completing a block plays a short flare: left rule pulses to teal, card settles 2px. Under 400ms.
7. **Parallax on the Monitor header only.** Nowhere else. Resist the urge.

Hard motion rules:
- Respect `prefers-reduced-motion: reduce` — kill all ScrollTrigger animations, keep only opacity transitions under 150ms, disable Lenis.
- **Kill every ScrollTrigger and GSAP context on unmount.** Use `gsap.context()` scoped to a ref and return `ctx.revert()` in the `useEffect` cleanup. Memory leaks from ScrollTrigger on route change are the #1 bug in apps like this.
- Never animate `top`/`left`/`width`/`height`. Transform and opacity only.
- Target 60fps on a mid-range Android phone.

---

## 8. DATA MODEL

Put these in `src/models/types.js`. They are documentation and editor hints only — plain JS at runtime.

```js
/** @typedef {'sleep'|'faith'|'body'|'home'|'transit'|'teaching'
 *          |'career'|'meeting'|'bhaijan'|'project'|'office'} Category */

/** @typedef {'foreground'|'background'} Layer */

/** @typedef {'pending'|'active'|'done'|'partial'|'missed'|'skipped'} BlockStatus */

/**
 * @typedef {Object} BlockTemplate
 * @property {string}   id
 * @property {string}   title
 * @property {Category} category
 * @property {Layer}    layer
 * @property {number}   startMin      minutes from 05:30 logical day start
 * @property {number}   durationMin
 * @property {string[]} days          ['Mon','Tue',...] this template applies to
 * @property {string=}  quotaKey
 * @property {boolean}  locked        meetings & classes can't be auto-moved
 */

/**
 * @typedef {Object} BlockInstance
 * @property {string}      id
 * @property {string}      templateId
 * @property {string}      logicalDate    'yyyy-MM-dd'
 * @property {string}      plannedStart   ISO
 * @property {string}      plannedEnd     ISO
 * @property {string|null} actualStart
 * @property {string|null} actualEnd
 * @property {BlockStatus} status
 * @property {number}      loggedMin
 * @property {string}      note
 * @property {string[]}    todoIds
 */

/**
 * @typedef {Object} Todo
 * @property {string}   id
 * @property {string}   title
 * @property {Category} category
 * @property {number}   estMin
 * @property {'must'|'should'|'could'} priority
 * @property {string|null} pinnedBlockId
 * @property {boolean}  done
 * @property {string}   createdOn
 * @property {number}   rolledCount
 */

/**
 * @typedef {Object} DayLog
 * @property {string}          logicalDate
 * @property {BlockInstance[]} blocks
 * @property {string[]}        todoIds
 * @property {Object.<string, {targetMin: number, loggedMin: number}>} quotas
 * @property {number}          sleepMin
 * @property {number}          adherencePct
 */
```

### Redux store shape

```js
{
  schedule: { templates: [/* BlockTemplate */], quotas: {} },   // user-editable, persisted
  today:    { logicalDate: '2026-08-04', blocks: [], activeBlockId: null,
              backgroundWindow: { loggedMin: 0, runningSince: null } },
  todos:    { byId: {}, allIds: [] },                            // normalised
  history:  { byDate: {} },                                      // DayLog keyed by logicalDate
  settings: { reminders: {}, prayerTimes: {}, reducedMotion: false }
}
```

Rules:
- Normalise `todos` by id. Never store an array you have to `.find()` through on every render.
- All derived numbers — adherence %, sleep debt, quota progress, "next block" — are **`createSelector` selectors**, never fields in state. Recomputing is cheap; stale duplicates are not.
- Persist `schedule`, `todos`, `history`, `settings`. Do **not** persist `today.activeBlockId` timers naively — on rehydrate, recompute the active block from the wall clock so a refresh mid-block resumes correctly.
- Generate the next day's `BlockInstance[]` lazily in a thunk that runs at 05:30, or on first load after that time. Roll the finished day into `history.byDate`.
- The ticking clock lives in **one** `useEffect` at the app root dispatching a `tick` action every 15 s. Do not put an interval in every component.

---

## 9. SCREENS

React Router v6, defined once in `src/router.jsx`. The Now Bar lives in a persistent layout route so it survives navigation.

1. `/` — **Today**: Now Bar + Timeline + todo drawer.
2. `/focus/:blockId` — **Focus session**.
3. `/monitor` — **The Monitor** (§5). Long scroll, GSAP-driven.
4. `/plan` — edit block templates, quotas, and reminder settings. Every hardcoded time in §3 must be editable here.
5. `/history` — day-by-day archive, scrubable.
6. `*` — error boundary route. A crash shows a recoverable screen with an export-my-data button, never a blank page.

---

## 10. QUALITY BAR — verify each before you finish

- [ ] `npm run build` and `npm run lint` both pass clean. Zero ESLint warnings, zero `react-hooks/exhaustive-deps` suppressions.
- [ ] No `.ts` or `.tsx` files anywhere. No type annotations in `.jsx`.
- [ ] `npm run preview` (production build) works, not just the dev server.
- [ ] A corrupted or half-written IndexedDB blob does not white-screen the app — the validator catches it and falls back.
- [ ] Every `useEffect` with a timer, listener, or GSAP context returns a cleanup function. Check every single one.
- [ ] Refresh at 01:00 AM still shows the correct logical day. Test the 00:00 boundary explicitly.
- [ ] Refresh mid-block resumes the active block with correct elapsed time.
- [ ] GSAP/ScrollTrigger fully cleaned up on every route change (check with a memory profile).
- [ ] Lenis does not break `position: sticky` on the Now Bar, or anchor links.
- [ ] Works fully offline after first load.
- [ ] Responsive from 360px to 2560px. The timeline is usable one-handed on a phone.
- [ ] Keyboard: `Space` = start/pause active block, `D` = done, `N` = new todo, `/` = search, visible focus rings throughout.
- [ ] `prefers-reduced-motion` path tested.
- [ ] Notification permission is requested contextually with an explanation, never on page load.
- [ ] Export produces a JSON file that re-imports losslessly.

## 11. COPY RULES

Plain, direct, second person. No exclamation marks, no encouragement, no "You've got this!". Errors say what happened and what to do. Empty states are instructions, not moods.

- Good: `Gym starts in 10 minutes.` / `No room today — 45 min short. Move to tomorrow or drop a "could".`
- Bad: `Time to crush your workout! 💪` / `Oops! Something went wrong.`

---

## 12. BUILD ORDER

1. Vite scaffold + Tailwind + ESLint/Prettier + Redux store skeleton + router shell.
2. Data model (`types.js`) + `getLogicalDay()` + `idb-keyval` persist engine + seed templates from §3.
3. Today screen: Now Bar + Timeline, no animation yet. Make the clock logic correct first.
4. Focus screen + time logging.
5. Todos + auto-fit.
6. Reminder scheduler + notifications.
7. Monitor screen visuals (static SVG first, correct data).
8. Lenis + GSAP layer over everything, in the order of §7.
9. PWA (`vite-plugin-pwa`), export/import, keyboard shortcuts, reduced-motion pass.
10. Self-critique pass: remove one accessory. Cut any animation that doesn't tell you something.

Start with steps 1–2. Show me the store shape, `types.js`, and `getLogicalDay()` before continuing.
