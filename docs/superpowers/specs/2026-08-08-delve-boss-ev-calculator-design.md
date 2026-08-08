# Delve Boss EV Calculator — Design

## Purpose

A third page for the site that estimates the expected value (EV) of
farming a Delve unique boss, given a set of item prices the user
supplies. Not a "true" EV in the statistical sense — PoE doesn't publish
real drop-rate data — but a transparent estimate built on the best
public data that exists: a community-run sample of 100 kills per boss.

## Non-goals

- No claim of authoritative/official drop rates. The page is explicit
  about its data source, version, and sample size everywhere the numbers
  are shown.
- No live currency pricing (no fetching current league exchange rates
  from any API/site) — the user supplies their own numbers, same as
  every other estimate in this app.
- No backend, no accounts, no persistence (unlike Track My Runs, there's
  no long play-session to protect against a refresh here — a user
  filling in prices can redo that in seconds, so `localStorage` isn't
  worth the added complexity for this page).

## Data source

All boss/item/rate data below is sourced from
[poewiki.net](https://www.poewiki.net), which in turn cites this Reddit
post for all three bosses:
`https://www.reddit.com/r/pathofexile/comments/1eudwiv/loot_from_100_of_each_delve_boss/`
— version 3.25.0, n=100 kills per boss. This is hardcoded into the page
as static data (not fetched at runtime — no build step, no dependencies,
matches the rest of the site).

**Aul, the Crystal King:**
| Item | Est. rate |
|---|---|
| Aul's Uprising | 61% |
| Luminous Trove | 16% |
| Crown of the Tyrant | 15% |
| Ahkeli's Meadow | 8% |
| Uzaza's Valley | 8% |
| Putembo's Mountain | 8% |
| Desecrated Virtue | *no rate data — blank, user-estimated* |

**Ahuatotli, the Blind:**
| Item | Est. rate |
|---|---|
| Cerberus Limb | 60% |
| Curiosity | 40% |
| Doryani's Machinarium | 16% |
| Ahkeli's Mountain | 8% |
| Uzaza's Meadow | 8% |
| Putembo's Valley | 8% |

**Kurgal, the Blackblooded:**
| Item | Est. rate |
|---|---|
| Hale Negator (1 socket) | 40% |
| Misery in Darkness | 20% |
| Hale Negator (2 socket) | 10% |
| Command of the Pit (1 socket) | 15% |
| Command of the Pit (2 socket) | 5% |
| Ahkeli's Valley | 10% |
| Uzaza's Mountain | 10% |
| Putembo's Meadow | 10% |
| Zorath's Eye of the Inevitable | ~50%, wiki-flagged as *preliminary* |

Rates are independent per-item chances (not mutually exclusive slots),
matching how the source presents them.

## Architecture

New static page `ev.html` + `ev.js`, same no-build/no-dependency pattern
as the rest of the site. `ev.js` holds both the static boss/item data
above and the DOM wiring, following the same file-shape precedent as
`track.js` (pure calc helpers + guarded DOM-wiring IIFE in one file, so
the calc helpers stay Node-testable via the same `typeof module` guard).
`style.css` gets a couple of additive rules if the existing card/table
styles don't already cover everything needed. The shared `.pagenav` gets
a third link, added to all three pages (`index.html`, `track.html`,
`ev.html`).

## Calculation

- `chaosValue(amount, currency, divineToChaosRate)` — converts an
  entered price to a chaos-equivalent number. `currency` is `'chaos'` or
  `'divine'`; when `'divine'`, multiplies by the shared rate (0 if the
  rate hasn't been entered, so an un-filled rate doesn't silently produce
  `NaN` — it just contributes 0 until the user fills it in).
- `itemEV(ratePercent, chaosPrice)` — `(ratePercent / 100) * chaosPrice`.
  A blank/invalid rate or price is treated as 0 (no contribution),
  consistent with how blank inputs are handled elsewhere in the app.
- `bossTotalEV(items)` — sum of each item's `itemEV`.
- Total for N runs — `bossTotalEV * runCount`, `runCount` defaulting to 1.

## UI

`ev.html`, same visual system as the other two pages:

- **Boss card**: a select/dropdown of the three bosses. Switching bosses
  re-renders the item list below with that boss's data (rates reset to
  the defaults above when switching — no cross-boss state to preserve).
- **Exchange rate card**: single input, "1 Divine = ___ Chaos", starts
  blank with a placeholder example (not a hardcoded real value, since
  league economies move constantly and guessing one would misinform
  people). A visible note: "Leave blank if you're pricing everything in
  chaos."
- **Items card**: one row per item for the selected boss —
  - Item name (plus a small "no rate data" tag for items like Desecrated
    Virtue that shipped without a sampled rate)
  - Drop rate % input, pre-filled from the data table, editable
  - Price input + a chaos/divine toggle (radio or small select) per row
  - A read-only "EV" cell per row showing that item's contribution
- **Result card**: Total EV per run (chaos), an optional "number of
  runs" input, and Total EV for that many runs.
- **Source footer**: always-visible line citing the Reddit study, wiki
  source, patch version (3.25.0), and sample size (n=100 per boss), plus
  the same-spirit disclaimer used elsewhere: "Estimate only — real drop
  rates aren't published by the game and may differ from this sample."

All calculation is live or on input change, matching the other two pages
— no submit button.

## Error handling

- Rate % and price inputs: blank/non-numeric treated as 0, never throws,
  never blocks other rows from computing.
- Divine exchange rate blank: divine-priced rows contribute 0 to EV
  (not silently wrong via `NaN`) until filled in; no error message
  needed, the 0 is self-explanatory once seen next to a blank rate
  field.
- Switching bosses mid-edit discards that boss's edited rates/prices
  (no persistence, no confirmation needed — this isn't a destructive
  action on the scale of Track My Runs' "Clear session", it's just
  re-filling a form).

## Testing

Same approach as the rest of the site: `chaosValue`, `itemEV`, and
`bossTotalEV` are pure functions, exported via the `typeof module` guard,
covered by a Node `assert`-based `tests/ev.test.js`. DOM wiring is
verified manually in-browser: switching bosses re-renders correctly,
entering prices/rates updates the per-row and total EV live, the
divine/chaos toggle converts correctly, and the "no rate data" item
doesn't break the total when its rate is left blank.

## Hosting / rollout

No change to the hosting approach. Per the same standing instruction as
the last feature: **do not push to `main`/live until the user has
reviewed it running locally.**
