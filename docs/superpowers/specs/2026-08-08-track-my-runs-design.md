# Track My Runs — Design

## Purpose

A second page for the PoE 5-way calculator site that lets a player log a
real play session run-by-run, and get back:

1. Their own real average XP/kills per run (instead of guessing or using
   the site's community-average default).
2. A copyable, formatted summary they can paste into a Reddit reply,
   making community data collection for the main calculator's calibration
   more structured than freeform numbers from memory.

## Non-goals

- No backend, no accounts. Data lives only in the user's own browser
  (`localStorage`), never transmitted anywhere by the app itself — sharing
  is a manual copy/paste the user chooses to do.
- Not a replacement for the main calculator; it's a companion tool linked
  from it.

## Architecture

A new static page `track.html`, plus its own small set of scripts,
following the same no-build, no-dependency pattern as the rest of the
site:

- `track.html` — structure/inputs/output for this page
- `track.js` — DOM wiring + localStorage persistence for this page
- Reuses the existing `data.js` (`XP_TABLE`) and `calc.js`
  (`xpPerRunFromPercent`, `xpToNextLevel`) — no duplicated XP math.
- `style.css` is shared as-is (same visual system); a couple of new rules
  are added for the run list/table, additive only.

`index.html` gets a small nav link to `track.html`, and vice versa, so
the two pages are discoverable from each other.

## Data model

A "session" is:

```js
{
  startLevel: 96,
  startXpIntoLevel: 0,       // derived from startPercent input, like the main calculator
  runs: [
    { level: 96, xpIntoLevel: <derived>, kills: 11400 | null },
    { level: 97, xpIntoLevel: <derived>, kills: 10800 | null },
    // ...
  ]
}
```

Each run entry stores the **absolute checkpoint** (level + xp-into-level
after that run), not a delta — deltas are always derived at render time
against the previous checkpoint (or the start, for the first run). This
avoids storing redundant/inconsistent state and matches how the main
calculator already treats level+XP as absolute checkpoints.

Session state is the single source of truth in memory (a plain JS object
in `track.js`), re-rendered fully on every change, and mirrored to
`localStorage` under the key `poe5way-track-session` after every change
(debouncing not needed at this scale). On page load, if that key exists,
the session is restored; otherwise a fresh empty session is created.

## Calculation

Reuses existing `calc.js`/`data.js` functions — no new XP math is
introduced:

- Converting a (level, percent) pair to an absolute xp-into-level value:
  `xpPerRunFromPercent(percent, level, XP_TABLE)` (already exists).
- Converting a checkpoint to total XP: `XP_TABLE[level] + xpIntoLevel`.
- Per-run XP gained: `thisCheckpointTotalXp - previousCheckpointTotalXp`.
  (Previous checkpoint is the start for run 1, else the prior run.)
- Per-run "% of that run's starting level": `xpGained /
  xpToNextLevel(previousCheckpointLevel, XP_TABLE) * 100`. Shown per-row
  only — % is level-relative, so it is not meaningful to average across
  runs at different levels. The average that *is* meaningful and shown in
  the summary is raw XP/run.
- Per-run XP/kill (only when kills entered for that run):
  `xpGained / kills`.

### Summary stats

- Total runs logged
- Total XP gained (sum of per-run deltas)
- Total kills (sum of per-run kills that were provided; omitted from the
  summary entirely if no run has kills)
- Average XP/run = total XP gained / total runs
- Average kills/run and average XP/kill (only shown if at least one run
  has kills)
- Level range covered (start level → last run's level)

### Copy summary format

Plain text, generated on demand (not stored), e.g.:

```
PoE 5-Way Tracking Session
Start: Level 96, 0% in
Run 1: -> Level 96, 62% (xp), 11,400 kills
Run 2: -> Level 97, 14% (xp), 10,800 kills
Run 3: -> Level 97, 71% (xp), 11,050 kills

Totals: 3 runs, 41,286,910 XP, 33,250 kills
Average: 13,762,303 XP/run, 11,083 kills/run, ~414 XP/kill
```

(Exact numbers are illustrative; real formatting matches
`formatNumber` already used in `app.js`.)

## UI

`track.html`, same visual system (dark card layout) as `index.html`:

- **Start card**: Level input + "% into level" input (percent only, no
  raw-XP-amount alternate mode — see rationale below), default 0.
- **Add Run card**: Level reached, % into level (percent only, same
  rationale), and an optional Kills field with a note: "Tip: reset the
  in-game kill counter (`/kills`) before the run, then enter what it
  shows after." An "Add run" button appends the entry
  and clears the run's inputs (Level pre-filled with the previous run's
  level, since it usually doesn't change run-to-run, ready to edit if it
  did).
- **Session list**: a simple table, one row per logged run — Run #,
  Level, % gained, XP gained, Kills (if any), XP/kill (if kills given).
  Each row has a small "remove" control in case of a typo.
- **Summary card**: the aggregate stats described above, live-updated as
  runs are added/removed.
- **Actions**: "Copy summary" button (copies the plain-text block to the
  clipboard via `navigator.clipboard.writeText`, with a brief "Copied!"
  confirmation swap on the button text), and "Clear session" button
  (clears both in-memory state and `localStorage`, behind a native
  `confirm()` since it's destructive and infrequent — acceptable here
  even though the main calculator avoids dialogs, because this is the
  one genuinely destructive action on the whole site).

Percent-only entry (no raw-XP alternate mode) is a deliberate
simplification versus the main calculator: this page's whole premise is
"type in what you just saw in your XP bar in-game," which PoE always
displays as a percentage. A raw-XP mode would add a second input path
for a number nobody actually has in front of them while playing.

## Error handling

- Level clamped to [1, 100] the same way the main calculator does.
- % clamped to [0, 99.999].
- Kills: optional; if entered, must be a non-negative number, else
  treated as not-provided (blank/invalid doesn't block adding the run —
  it just means that run contributes no kill data).
- "Add run" is disabled (or a no-op with an inline message) if the
  resulting checkpoint would be at or before the previous checkpoint's
  total XP — mirrors the main calculator's "target must be after start"
  validation, applied run-to-run.
- `localStorage` unavailable/throwing (e.g. private browsing edge cases)
  degrades gracefully: session still works in-memory for the current
  page load, persistence is just silently skipped (wrapped in try/catch).

## Testing

Same approach as the rest of the site: pure logic (checkpoint-to-XP
conversion, per-run delta computation, summary aggregation) is factored
into plain functions in `track.js` that don't touch the DOM, exported via
the same `typeof module !== 'undefined'` guard used by `calc.js`/`data.js`,
and covered by a Node `assert`-based test file
(`tests/track.test.js`). DOM wiring itself is verified manually in-browser
(same pattern as Task 4 of the original build): add a few runs, confirm
the table/summary/copy output are correct, confirm a page refresh
restores the session from `localStorage`, confirm "Clear session" empties
it.

## Hosting / rollout

No change to the hosting approach — same repo, same GitHub Pages site,
`track.html` is just another static file that ships alongside `index.html`.
Per explicit instruction: **do not push this to `main`/live until the
user has reviewed it running locally.**
