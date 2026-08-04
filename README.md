# Circadia

A single-user, offline-first daily operating system. One fixed, aggressive schedule; the app's job
is to run it, nag when it slips, and show the truth at the end of the day.

No backend, no accounts, no network dependency beyond one optional prayer-times lookup. Everything
lives in this browser's IndexedDB.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build
npm run preview    # serve the production build (needed to test the service worker)
npm run lint       # zero warnings tolerated
```

---

## The date rule

Read this before changing anything time-related. It is the load-bearing decision.

**A logical day runs 05:30 → 05:30.** Everything between midnight and 05:30 belongs to the
*previous* calendar date. `getLogicalDay()` in [src/lib/time.js](src/lib/time.js) is the only
place that decides this, and nothing outside that module does raw `Date` arithmetic across
midnight.

Two consequences worth stating out loud:

- The active day is 05:30 → 02:00, exactly as specified, and the 00:00–02:00 tail is booked against
  the day it belongs to rather than the date on the wall.
- Core sleep (02:00–05:30) therefore sits at the **bottom** of the timeline at `startMin 1230`, not
  the top. Its hours count toward the day that just finished, which is the only arrangement in which
  a sleep-debt ledger reads correctly — "how much did I sleep for Tuesday?" means the sleep at the
  end of Tuesday night.

Every block position is stored as `startMin`: minutes since 05:30, `0`–`1439`. The timezone is
pinned to `Asia/Kolkata`.

---

## Two layers of time

The domain concept the data model is built around.

**Foreground blocks** are sequential and non-overlapping — one active at a time. **The background
window** is Office Work, 18:00 → 02:00, running *underneath* everything in that span and accruing
its own hours.

The timeline renders these as two parallel lanes: a thin continuous violet ribbon on the left and
the foreground blocks beside it. A foreground block inside the window carries a dashed "layered"
edge.

Office work accrues whenever the clock is inside the window, the window is not paused, and no
foreground block is running — literally "whatever fills the gaps". This is the reading that makes
the 4h target mean something; crediting the full eight hours automatically would make the number
meaningless. The Now Bar's office ribbon doubles as a pause toggle and shows `running` / `held` /
`paused` so the rule is never invisible.

---

## The two conflicts the app surfaces

Both are in the schedule by design and neither is hidden.

**Sleep.** Class days give 5h 30m, non-class days 6h 30m; 41h 30m a week, a 5.93h/day average. The
6h target is met on a *weekly average*, so it is typed `weeklyAverage` and never fires a breach. The
Sleep Debt Ledger shows a rolling 7-day balance that turns red below −180 min.

For a day still in progress the target is **pro-rated** by how much of that day's scheduled sleep
has actually elapsed. Without that, the ledger reports six hours of debt at breakfast, which is
noise rather than information.

**Interview prep.** 2h is asked for, but on class days Sana's class holds the 23:30 slot, so only
1h fits. This shows as a permanent chip — `Class-day shortfall: −1h interview prep` — with a
one-tap **Rebalance** that swaps the 13:30 applications hour into prep, for today or for every class
day. It deliberately does **not** fire as a breach: a quota the schedule never offered enough time
for is a plan problem, not a today-failure, and firing a red alarm about it every morning would
train you to ignore red alarms.

---

## Reminders

Four escalating tiers, each with a distinct synthesised audio cue, a Web Notification and an in-app
toast. Notifications degrade cleanly: service worker (so `Start` / `Snooze 5` buttons exist) → plain
`Notification` → toast only.

| Tier | Trigger |
|---|---|
| Nudge | 10 min before a block starts |
| Start | 2 min after start, if still untouched |
| Drift | 25% past the block's end, unfinished. Sticky, shows the knock-on |
| Breach | a quota can no longer be met with the time left |

Plus fixed alarms at 01:45, 01:55, 05:25, 05:30 and 05:55, and the five prayer times (Aladhan,
Mumbai, method 1, cached per day, hardcoded fallback offline).

Nudge, start and drift are silenced during sleep and meeting blocks. Breaches and the fixed wake
alarms are **not** — the 05:25 and 05:30 alarms exist precisely to interrupt sleep.

Long `setTimeout`s do not survive a throttled background tab, so the scheduler only arms real timers
for the next 60 seconds and otherwise catches up from the 15-second state tick. Anything that came
due while the tab was asleep fires once, not forty times and not never.

---

## Architecture

```
src/
  models/       types.js (JSDoc typedefs), validators.js (runtime I/O gates)
  lib/          time, seed schedule, schedule maths, scoring, autofit, layout,
                reminders, notify, audio, prayer, colors, svgPath, dataIO
  store/        five slices, idb-keyval persist engine, memoised selectors, thunks
  app/          ClockProvider (the only interval), ToastProvider
  motion/       SmoothScrollProvider (Lenis + GSAP), RouteMotion, useReducedMotion
  components/   Layout, NowBar, Timeline, BlockCard, TodoDrawer, QuotaStrip,
                BreachBanner, NavRail, CommandPalette, ErrorBoundary
  monitor/      DayDial, SleepDebtLedger, ConsistencyField, LoadBraid, HeadlineStats
  screens/      Today, Focus, Monitor, Plan, History, Recovery, RouteError
  sw.js         custom service worker (injectManifest)
```

**State.** Five slices: `schedule`, `today`, `todos`, `history`, `settings`. Todos are normalised by
id. Every derived number — adherence, sleep debt, quota progress, breaches, next block — is a
`createSelector` and never a field in state. "Now" comes from `today.lastTickAt` so selectors stay
memoised; a selector that read `Date.now()` would recompute on every call.

**One clock.** A single `useEffect` in `ClockProvider` runs one interval: 1s for countdown display,
15s for the redux `tick`. No component starts its own.

**Persistence.** IndexedDB via `idb-keyval`, wired as a `redux-persist` storage engine.
`localStorage` holds only UI preferences. Every slice read back out goes through the validators; a
slice that fails validation is replaced with a safe default and the user is told, rather than being
handed a white screen.

`today` *is* persisted — losing a day's work on refresh would be worse than the alternative — but it
is never trusted. `activeBlockId` is stripped by the validator, and the `reconcile` reducer
recomputes the active block from the wall clock on boot. Time is credited only up to 90 seconds past
the last known tick, so a refresh mid-block is seamless while a laptop closed for three hours is not
logged as three hours of work.

**Plain JS, no TypeScript.** Shared shapes are documented as JSDoc `@typedef` in
[src/models/types.js](src/models/types.js); components taking more than two props carry PropTypes;
everything crossing an I/O boundary goes through
[src/models/validators.js](src/models/validators.js). ESLint runs with
`react-hooks/exhaustive-deps` as an error and zero suppressions — with no compiler, the linter is
the safety net.

**Motion.** GSAP + ScrollTrigger, with Lenis driving the *window* scroller (not a transformed
wrapper) so `position: sticky` and anchor links keep working. Every GSAP effect is scoped to a ref
with `gsap.context()` and reverted on unmount. Transform and opacity only; never `top`/`left`/
`width`/`height`.

Scroll-in animations use `gsap.from`, never `gsap.to` off a hidden initial state. A card is visible
until the moment its trigger fires, so a measurement that lands wrong costs you an animation rather
than the content. Parallax exists on the Monitor header and nowhere else.

`prefers-reduced-motion: reduce`, or the toggle in Plan, disables Lenis and every ScrollTrigger and
leaves only sub-150ms opacity transitions.

---

## Keyboard

| Key | Action |
|---|---|
| `Space` | start / pause the active block |
| `D` | mark it done |
| `N` | new todo |
| `/` | search blocks, todos and screens |

Ignored while typing in a field, and never swallows a modified combination.

---

## Data

Export produces a JSON file that re-imports losslessly (Plan → Data). It is also the first button on
the crash-recovery screen, because the moment you most want your data out is the moment the app has
just fallen over.

Nothing is sent anywhere. The only outbound request the app ever makes is the prayer-times lookup,
and it works without it.
