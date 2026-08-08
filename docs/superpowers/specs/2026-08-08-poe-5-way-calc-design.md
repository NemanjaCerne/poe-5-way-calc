# PoE 5-Way Leveling Calculator — Design

## Purpose

A static web app that tells a Path of Exile player roughly how many 5-way
(Domain of Timeless Conflict) runs they need to go from a starting
level/XP to a target level/XP.

## Non-goals

- No backend, no accounts, no persistence beyond the current page load.
- No claim of exact precision — 5-way XP-per-run is inherently variable
  (party size, juice, RNG). The tool gives a calibrated estimate, and is
  explicit about that in the UI.

## Architecture

Fully static site, no build step, no dependencies:

- `index.html` — structure/inputs/output
- `style.css` — styling
- `data.js` — exact cumulative XP-per-level table, levels 1–100
- `calc.js` — penalty formula, XP-per-run scaling, run-count simulation,
  UI wiring

Deployed as-is via GitHub Pages (see Hosting).

## Data

`data.js` exports `XP_TABLE`, an array indexed by level (1–100) of total
cumulative experience required to reach that level. Sourced and verified
against the community-maintained PoE experience table (level 99 total +
level 99→100 delta reconciles exactly to the level 100 total,
4,250,334,444).

## Calculation model

### Experience penalty formula

```
safeZone(level)              = floor(3 + level / 16)
effectiveDifference(a, b)    = max(|a - b| - safeZone(a), 0)
penaltyMultiplier(level, monsterLevel) =
    max( ((level + 5) / (level + 5 + effectiveDifference(level, monsterLevel) ^ 2.5)) ^ 1.5, 0.01 )
```

`monsterLevel` defaults to a fixed constant (`DOMAIN_MONSTER_LEVEL = 80`)
representing the effective level of the Domain of Timeless Conflict for a
typical high-tier 5-way. This is not exposed in the UI (out of scope —
advanced users calibrate via measured %/XP instead, which implicitly
captures the real monster level).

### XP-per-run reference point

The app always resolves to a single "XP-per-run at a reference level"
value, from one of these sources (in order of precedence: manual advanced
entry, else preset):

1. **Preset** (Casual / Average / Juiced) — each maps to a hardcoded
   XP-per-run at level 99, derived from the researched anchor of ~8-10%
   of the level 99→100 XP requirement per run for a typical juiced group:
   - Casual: 6% of level 99→100 requirement
   - Average: 9% of level 99→100 requirement
   - Juiced: 13% of level 99→100 requirement
2. **Advanced: manual XP amount** — user enters a raw XP-per-run number
   directly, plus the level it was observed at (defaults to start level).
3. **Advanced: manual percentage** — user enters "I got X% at level Y";
   converted to XP-per-run as `X% * xpToNextLevel(Y)`.

### Scaling across levels

Given a reference (`refLevel`, `xpPerRunAtRef`), XP-per-run at any other
level `L` is:

```
xpPerRun(L) = xpPerRunAtRef * penaltyMultiplier(L, DOMAIN_MONSTER_LEVEL)
                              / penaltyMultiplier(refLevel, DOMAIN_MONSTER_LEVEL)
```

### Run simulation

Given start (`startLevel`, `startXpIntoLevel` default 0) and target
(`targetLevel`, `targetXpIntoLevel` default 0):

1. `startTotalXp = XP_TABLE[startLevel] + startXpIntoLevel`
2. `targetTotalXp = XP_TABLE[targetLevel] + targetXpIntoLevel`
3. Loop: track `currentTotalXp = startTotalXp`, `currentLevel = startLevel`,
   `runs = 0`. While `currentTotalXp < targetTotalXp`: recompute
   `currentLevel` from `currentTotalXp` via the table, add
   `xpPerRun(currentLevel)` to `currentTotalXp`, increment `runs`.
4. Report `runs` (this run may overshoot the target; that's fine, "runs
   needed" rounds up by construction) and `targetTotalXp - startTotalXp`
   as the total XP gap for context.

This loop is O(runs), at most a few thousand iterations even at floor
efficiency — trivial for a browser.

## UI

Single page, single column:

- **Start**: Level (number input, 1-100), XP into level (optional number,
  default 0) — or a "% into level" toggle as a friendlier alternative
  entry mode for the same value.
- **Target**: same shape as Start.
- **Efficiency**: dropdown, Casual / Average / Juiced, default Average.
- **Advanced** (collapsed `<details>` section): radio choice of "use
  preset above" / "XP per run" / "% at level", with the relevant input(s)
  shown based on choice.
- **Result**: large "≈ N runs" output, with a secondary line showing
  total XP needed and the assumed XP/run at start and target levels (so
  the user can sanity-check the estimate).
- Static disclaimer line: "Estimate only — actual 5-way XP varies with
  party size, juice, and RNG."

All calculation is live (recompute on input change), no submit button.

## Error handling

- Levels clamped to [1, 100] on blur.
- Target must resolve to a higher total XP than Start; if not, show an
  inline message ("target is at or before start") instead of a run count.
- Non-numeric/empty required inputs: result area shows a neutral prompt
  ("enter your levels above") rather than an error or a stale number.
- No network calls exist, so no network-error states are needed.

## Testing

No test framework (no build tooling at all, by design). Verification is
manual, done once during implementation:

- Confirm `XP_TABLE` reconciles (level 99 total + delta = level 100 total).
- Confirm penalty multiplier is 1.0 inside the safe zone and decreases
  outside it, floored at 0.01.
- Confirm advanced "% at level" mode and "XP amount" mode produce the same
  result for an equivalent input (e.g. 9% at level 99 vs. the
  corresponding raw XP number).
- Confirm a 90→100 run at "Average" produces a plausible run count (same
  order of magnitude as the ~10-30 community range for 99→100 alone).

## Hosting

Static site, no backend → GitHub Pages. New standalone repo
`poe-5-way-calc` (separate from the existing VSCODE/Forbidden_Calc repo
this folder happened to be nested under). Push to `main`, enable Pages
(Settings → Pages → deploy from `main` / root), free forever, live at
`https://<username>.github.io/poe-5-way-calc/`.
