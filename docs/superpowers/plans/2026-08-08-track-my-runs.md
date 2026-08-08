# Track My Runs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a second static page, `track.html`, where a user logs a real PoE 5-way session run-by-run and gets personal average stats plus a copyable Reddit-ready summary.

**Architecture:** One new file `track.js` holds both the pure session/calculation logic (Node-testable, same `typeof module` export guard pattern as `calc.js`/`data.js`) and the DOM wiring for `track.html`, mirroring how `app.js` wires `index.html`. `track.js` reuses `XP_TABLE` (from `data.js`) and `xpToNextLevel` (from `calc.js`) rather than duplicating XP math. `style.css` gets additive rules (nav bar, table, buttons) shared by both pages. `index.html` and `track.html` both get a small nav linking to each other.

**Tech Stack:** Same as the rest of the site — vanilla HTML/CSS/JS, no build step, no dependencies. `localStorage` for session persistence, `navigator.clipboard` for the copy-summary action.

## Global Constraints

- No backend, no accounts — session data lives only in the browser's `localStorage`, under the key `poe5way-track-session` (per spec: Architecture / Data model).
- Percent-only entry for Start and each run (no raw-XP alternate mode) — this page's premise is "type what you saw in-game" (per spec: UI rationale).
- Levels clamped to [1, 100], percent clamped to [0, 99.999] (per spec: Error handling).
- **Do not push to `main`/live until the user has reviewed it running locally** (per spec: Hosting / rollout, and explicit user instruction).

---

### Task 1: Pure session/calculation logic

**Files:**
- Create: `track.js` (this task adds only the top, non-DOM portion — Task 3 appends the DOM-wiring portion to the same file)
- Test: `tests/track.test.js`

**Interfaces:**
- Consumes: `XP_TABLE` (passed as `xpTable` param, from `data.js`), `xpToNextLevel(level, xpTable)` (from `calc.js` — resolved via `require('./calc.js')` in Node, or the browser global `xpToNextLevel` from `calc.js`'s `<script>` tag).
- Produces (exported via `module.exports` in Node, plain function declarations as browser globals):
  - `createSession(startLevel, startXpIntoLevel) -> { startLevel, startXpIntoLevel, runs: [] }`
  - `checkpointTotalXp(checkpoint, xpTable) -> number`
  - `previousCheckpoint(session, runIndex) -> { level, xpIntoLevel }`
  - `percentIntoLevel(level, xpIntoLevel, xpTable) -> number`
  - `computeRunStats(session, runIndex, xpTable) -> { runNumber, level, xpGained, percentOfLevel, kills, xpPerKill }`
  - `canAddRun(session, level, xpIntoLevel, xpTable) -> boolean`
  - `addRun(session, level, xpIntoLevel, kills)` (mutates `session.runs`)
  - `removeRun(session, index)` (mutates `session.runs`)
  - `computeSummary(session, xpTable) -> { runCount, totalXp, avgXpPerRun, hasKills, totalKills, avgKillsPerRun, avgXpPerKill, startLevel, endLevel }`
  - `formatNumber(n) -> string`, `formatPercent(n) -> string`
  - `formatSummaryText(session, xpTable) -> string`

- [ ] **Step 1: Write the failing test**

Create `tests/track.test.js`:

```js
const assert = require('assert');
const { XP_TABLE } = require('../data.js');
const {
  createSession, checkpointTotalXp, previousCheckpoint, percentIntoLevel,
  computeRunStats, canAddRun, addRun, removeRun, computeSummary,
  formatNumber, formatPercent, formatSummaryText,
} = require('../track.js');

// createSession / checkpointTotalXp
const s0 = createSession(96, 0);
assert.deepStrictEqual(s0, { startLevel: 96, startXpIntoLevel: 0, runs: [] });
assert.strictEqual(checkpointTotalXp({ level: 96, xpIntoLevel: 100 }, XP_TABLE), XP_TABLE[96] + 100);

// previousCheckpoint: run 0 falls back to session start
assert.deepStrictEqual(previousCheckpoint(s0, 0), { level: 96, xpIntoLevel: 0 });

// percentIntoLevel
assert.strictEqual(percentIntoLevel(99, 0, XP_TABLE), 0);
const halfway99 = (XP_TABLE[100] - XP_TABLE[99]) / 2;
assert.ok(Math.abs(percentIntoLevel(99, halfway99, XP_TABLE) - 50) < 1e-9);

// addRun / canAddRun / computeRunStats
const session = createSession(98, 0);
assert.strictEqual(canAddRun(session, 98, 0, XP_TABLE), false, 'no-progress run should be rejected');

const runOneXp = Math.round(0.08 * (XP_TABLE[99] - XP_TABLE[98]));
assert.strictEqual(canAddRun(session, 98, runOneXp, XP_TABLE), true);
addRun(session, 98, runOneXp, 10200);
assert.strictEqual(session.runs.length, 1);

const stats1 = computeRunStats(session, 0, XP_TABLE);
assert.strictEqual(stats1.runNumber, 1);
assert.strictEqual(stats1.xpGained, runOneXp);
assert.strictEqual(stats1.kills, 10200);
assert.ok(Math.abs(stats1.xpPerKill - runOneXp / 10200) < 1e-9);
assert.ok(Math.abs(stats1.percentOfLevel - 8) < 0.01);

// addRun with no kills -> kills stays null, xpPerKill null
addRun(session, 99, 0, null);
const stats2 = computeRunStats(session, 1, XP_TABLE);
assert.strictEqual(stats2.kills, null);
assert.strictEqual(stats2.xpPerKill, null);

// removeRun
const beforeRemoveCount = session.runs.length;
removeRun(session, 1);
assert.strictEqual(session.runs.length, beforeRemoveCount - 1);

// computeSummary: single run with kills
const summary = computeSummary(session, XP_TABLE);
assert.strictEqual(summary.runCount, 1);
assert.strictEqual(summary.totalXp, runOneXp);
assert.strictEqual(summary.avgXpPerRun, runOneXp);
assert.strictEqual(summary.hasKills, true);
assert.strictEqual(summary.totalKills, 10200);
assert.strictEqual(summary.avgKillsPerRun, 10200);
assert.ok(Math.abs(summary.avgXpPerKill - runOneXp / 10200) < 1e-9);
assert.strictEqual(summary.startLevel, 98);
assert.strictEqual(summary.endLevel, 98);

// computeSummary: no runs at all
const emptySummary = computeSummary(createSession(90, 0), XP_TABLE);
assert.strictEqual(emptySummary.runCount, 0);
assert.strictEqual(emptySummary.avgXpPerRun, 0);
assert.strictEqual(emptySummary.hasKills, false);
assert.strictEqual(emptySummary.totalKills, null);

// formatNumber / formatPercent
assert.strictEqual(formatNumber(1234567), '1,234,567');
assert.strictEqual(formatPercent(8.04), '8%');
assert.strictEqual(formatPercent(8.06), '8.1%');

// formatSummaryText: sanity check on shape, not exact string
const text = formatSummaryText(session, XP_TABLE);
assert.ok(text.indexOf('PoE 5-Way Tracking Session') === 0);
assert.ok(text.indexOf('Start: Level 98') !== -1);
assert.ok(text.indexOf('Run 1:') !== -1);
assert.ok(text.indexOf('Totals: 1 runs') !== -1);
assert.ok(text.indexOf('10,200 kills') !== -1);

console.log('track.test.js: all assertions passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/track.test.js`
Expected: `Error: Cannot find module '../track.js'`

- [ ] **Step 3: Write the logic portion of `track.js`**

```js
var _calcDeps = (typeof module !== 'undefined' && module.exports)
  ? require('./calc.js')
  : { xpToNextLevel: xpToNextLevel };

var xpToNextLevelRef = _calcDeps.xpToNextLevel;

function createSession(startLevel, startXpIntoLevel) {
  return { startLevel: startLevel, startXpIntoLevel: startXpIntoLevel || 0, runs: [] };
}

function checkpointTotalXp(checkpoint, xpTable) {
  return xpTable[checkpoint.level] + checkpoint.xpIntoLevel;
}

function previousCheckpoint(session, runIndex) {
  if (runIndex === 0) {
    return { level: session.startLevel, xpIntoLevel: session.startXpIntoLevel };
  }
  return session.runs[runIndex - 1];
}

function percentIntoLevel(level, xpIntoLevel, xpTable) {
  var denom = xpToNextLevelRef(level, xpTable);
  return denom > 0 ? (xpIntoLevel / denom) * 100 : 0;
}

function computeRunStats(session, runIndex, xpTable) {
  var run = session.runs[runIndex];
  var prev = previousCheckpoint(session, runIndex);
  var prevTotalXp = checkpointTotalXp(prev, xpTable);
  var totalXp = checkpointTotalXp(run, xpTable);
  var xpGained = totalXp - prevTotalXp;
  var denom = xpToNextLevelRef(prev.level, xpTable);
  var percentOfLevel = denom > 0 ? (xpGained / denom) * 100 : 0;
  var xpPerKill = (run.kills != null && run.kills > 0) ? xpGained / run.kills : null;
  return {
    runNumber: runIndex + 1,
    level: run.level,
    xpGained: xpGained,
    percentOfLevel: percentOfLevel,
    kills: run.kills,
    xpPerKill: xpPerKill,
  };
}

function canAddRun(session, level, xpIntoLevel, xpTable) {
  var prev = session.runs.length > 0
    ? session.runs[session.runs.length - 1]
    : { level: session.startLevel, xpIntoLevel: session.startXpIntoLevel };
  var prevTotalXp = checkpointTotalXp(prev, xpTable);
  var newTotalXp = xpTable[level] + xpIntoLevel;
  return newTotalXp > prevTotalXp;
}

function addRun(session, level, xpIntoLevel, kills) {
  var validKills = (kills != null && !isNaN(kills) && kills >= 0) ? kills : null;
  session.runs.push({ level: level, xpIntoLevel: xpIntoLevel, kills: validKills });
}

function removeRun(session, index) {
  session.runs.splice(index, 1);
}

function computeSummary(session, xpTable) {
  var totalXp = 0;
  var totalKills = 0;
  var xpForKillRuns = 0;
  var killRunCount = 0;
  var runCount = session.runs.length;

  for (var i = 0; i < runCount; i++) {
    var stats = computeRunStats(session, i, xpTable);
    totalXp += stats.xpGained;
    if (stats.kills != null) {
      totalKills += stats.kills;
      xpForKillRuns += stats.xpGained;
      killRunCount += 1;
    }
  }

  var hasKills = killRunCount > 0;

  return {
    runCount: runCount,
    totalXp: totalXp,
    avgXpPerRun: runCount > 0 ? totalXp / runCount : 0,
    hasKills: hasKills,
    totalKills: hasKills ? totalKills : null,
    avgKillsPerRun: hasKills ? totalKills / killRunCount : null,
    avgXpPerKill: (hasKills && totalKills > 0) ? xpForKillRuns / totalKills : null,
    startLevel: session.startLevel,
    endLevel: runCount > 0 ? session.runs[runCount - 1].level : session.startLevel,
  };
}

function formatNumber(n) {
  return Math.round(n).toLocaleString('en-US');
}

function formatPercent(n) {
  return (Math.round(n * 10) / 10) + '%';
}

function formatSummaryText(session, xpTable) {
  var lines = [];
  lines.push('PoE 5-Way Tracking Session');
  lines.push(
    'Start: Level ' + session.startLevel + ', ' +
    formatPercent(percentIntoLevel(session.startLevel, session.startXpIntoLevel, xpTable)) + ' in'
  );

  for (var i = 0; i < session.runs.length; i++) {
    var s = computeRunStats(session, i, xpTable);
    var line = 'Run ' + s.runNumber + ': -> Level ' + s.level + ', ' + formatPercent(s.percentOfLevel) + ' (xp)';
    if (s.kills != null) {
      line += ', ' + formatNumber(s.kills) + ' kills';
    }
    lines.push(line);
  }

  var summary = computeSummary(session, xpTable);
  lines.push('');
  var totalsLine = 'Totals: ' + summary.runCount + ' runs, ' + formatNumber(summary.totalXp) + ' XP';
  if (summary.hasKills) {
    totalsLine += ', ' + formatNumber(summary.totalKills) + ' kills';
  }
  lines.push(totalsLine);

  var avgLine = 'Average: ' + formatNumber(summary.avgXpPerRun) + ' XP/run';
  if (summary.hasKills) {
    avgLine += ', ' + formatNumber(summary.avgKillsPerRun) + ' kills/run, ~' + formatNumber(summary.avgXpPerKill) + ' XP/kill';
  }
  lines.push(avgLine);

  return lines.join('\n');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    createSession: createSession,
    checkpointTotalXp: checkpointTotalXp,
    previousCheckpoint: previousCheckpoint,
    percentIntoLevel: percentIntoLevel,
    computeRunStats: computeRunStats,
    canAddRun: canAddRun,
    addRun: addRun,
    removeRun: removeRun,
    computeSummary: computeSummary,
    formatNumber: formatNumber,
    formatPercent: formatPercent,
    formatSummaryText: formatSummaryText,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/track.test.js`
Expected: prints `track.test.js: all assertions passed`

- [ ] **Step 5: Commit**

```bash
git add track.js tests/track.test.js
git commit -m "Add Track My Runs session logic (checkpoints, stats, summary text)"
```

---

### Task 2: Page structure, nav links, and styling

**Files:**
- Create: `track.html`
- Modify: `index.html` (add nav bar linking to `track.html`)
- Modify: `style.css` (nav bar, table, and button rules — additive)

**Interfaces:**
- Produces DOM ids Task 3 binds to: `#startLevel`, `#startPercent`, `#runLevel`, `#runPercent`, `#runKills`, `#addRunBtn`, `#addRunError`, `#runsTableBody`, `#emptyState`, `#summaryCard`, `#summaryRuns`, `#summaryTotalXp`, `#summaryAvgXp`, `#summaryKillsRow`, `#summaryTotalKills`, `#summaryAvgKills`, `#summaryAvgXpPerKill`, `#summaryLevelRange`, `#copySummaryBtn`, `#copyStatus`, `#clearSessionBtn`.
- Loads scripts in order: `data.js`, `calc.js`, `track.js` (track.js is written across Tasks 1 and 3; both portions land in the same file, so this script tag is correct now).

- [ ] **Step 1: Add a nav bar to `index.html`**

In `index.html`, immediately after `<main>` and before the `<h1>`:

```html
    <nav class="pagenav">
      <a href="index.html" class="active">Calculator</a>
      <a href="track.html">Track My Runs</a>
    </nav>

```

- [ ] **Step 2: Write `track.html`**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Track My Runs — PoE 5-Way Calculator</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <nav class="pagenav">
      <a href="index.html">Calculator</a>
      <a href="track.html" class="active">Track My Runs</a>
    </nav>

    <h1>Track My Runs</h1>
    <p class="subtitle">Log a real session run-by-run to see your own average XP and kills per run.</p>

    <section class="card">
      <h2>Start</h2>
      <label for="startLevel">Level</label>
      <input type="number" id="startLevel" min="1" max="100" value="96">

      <label for="startPercent">% into level</label>
      <input type="number" id="startPercent" min="0" max="99.999" step="0.1" value="0">
    </section>

    <section class="card">
      <h2>Add Run</h2>
      <label for="runLevel">Level reached</label>
      <input type="number" id="runLevel" min="1" max="100" value="96">

      <label for="runPercent">% into level</label>
      <input type="number" id="runPercent" min="0" max="99.999" step="0.1" value="0">

      <label for="runKills">Kills this run (optional)</label>
      <input type="number" id="runKills" min="0" step="1" placeholder="e.g. 10200">
      <p class="note">Tip: reset the in-game kill counter (<code>/kills</code>) before the run, then enter what it shows after.</p>

      <div id="addRunError" class="error hidden"></div>
      <button type="button" id="addRunBtn" class="primary-btn">Add run</button>
    </section>

    <section class="card">
      <h2>Session</h2>
      <p id="emptyState" class="note">No runs logged yet.</p>
      <table class="runs-table hidden" id="runsTable">
        <thead>
          <tr>
            <th>#</th>
            <th>Level</th>
            <th>% gained</th>
            <th>XP gained</th>
            <th>Kills</th>
            <th>XP/kill</th>
            <th></th>
          </tr>
        </thead>
        <tbody id="runsTableBody"></tbody>
      </table>
    </section>

    <section class="card result" id="summaryCard">
      <h2>Summary</h2>
      <div class="detail">
        Runs: <span id="summaryRuns">0</span><br>
        Total XP: <span id="summaryTotalXp">-</span><br>
        Average XP/run: <span id="summaryAvgXp">-</span><br>
        <span id="summaryKillsRow" class="hidden">
          Total kills: <span id="summaryTotalKills">-</span><br>
          Average kills/run: <span id="summaryAvgKills">-</span><br>
          Average XP/kill: <span id="summaryAvgXpPerKill">-</span><br>
        </span>
        Level range: <span id="summaryLevelRange">-</span>
      </div>

      <div class="actions-row">
        <button type="button" id="copySummaryBtn" class="action-btn">Copy summary</button>
        <button type="button" id="clearSessionBtn" class="action-btn">Clear session</button>
      </div>
      <p id="copyStatus" class="note hidden">Copied!</p>
    </section>

    <p class="disclaimer">Saved locally in your browser only &mdash; nothing is sent anywhere unless you paste it yourself.</p>
  </main>

  <script src="data.js"></script>
  <script src="calc.js"></script>
  <script src="track.js"></script>
</body>
</html>
```

- [ ] **Step 3: Add nav/table/button styles to `style.css`**

Append:

```css
.pagenav {
  display: flex;
  gap: 1rem;
  margin-bottom: 1.5rem;
  font-size: 0.9rem;
}

.pagenav a {
  color: var(--muted);
  text-decoration: none;
}

.pagenav a.active {
  color: var(--accent);
  font-weight: 600;
}

table.runs-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
  margin-top: 0.5rem;
}

table.runs-table th, table.runs-table td {
  text-align: left;
  padding: 0.35rem 0.5rem;
  border-bottom: 1px solid var(--border);
}

table.runs-table th {
  color: var(--muted);
  font-weight: 600;
  text-transform: uppercase;
  font-size: 0.75rem;
}

.remove-btn {
  background: none;
  border: none;
  color: var(--error);
  cursor: pointer;
  font-size: 0.85rem;
  padding: 0;
}

.actions-row {
  display: flex;
  gap: 0.75rem;
  margin-top: 1rem;
}

button.action-btn {
  background: var(--card-bg);
  border: 1px solid var(--border);
  color: var(--text);
  padding: 0.5rem 1rem;
  border-radius: 0.25rem;
  cursor: pointer;
  font-size: 0.9rem;
}

button.action-btn:hover {
  border-color: var(--accent);
}

button.primary-btn {
  background: var(--accent);
  color: #1a1400;
  border: none;
  padding: 0.5rem 1rem;
  border-radius: 0.25rem;
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 600;
  margin-top: 0.75rem;
}
```

- [ ] **Step 4: Commit**

```bash
git add index.html track.html style.css
git commit -m "Add Track My Runs page structure, nav links, and styling"
```

(No automated test for this task — static markup/styling. Task 3 exercises it.)

---

### Task 3: DOM wiring (append to `track.js`)

**Files:**
- Modify: `track.js` (append DOM-wiring code below the Task 1 logic/exports — the `module.exports` block from Task 1 stays as the file's Node-facing surface; everything below runs only in the browser)

**Interfaces:**
- Consumes: `XP_TABLE` (global from `data.js`), all Task 1 functions (available as globals in-browser since `track.js` is loaded as a classic script), and the DOM ids from Task 2.
- Produces: no exports — entry point wiring the page.

- [ ] **Step 1: Append DOM wiring to `track.js`**

```js
(function () {
  var STORAGE_KEY = 'poe5way-track-session';
  var session = null;

  function clampLevel(value) {
    var n = parseInt(value, 10);
    if (isNaN(n)) return 1;
    return Math.max(1, Math.min(100, n));
  }

  function clampPercent(value) {
    var n = parseFloat(value);
    if (isNaN(n)) return 0;
    return Math.max(0, Math.min(99.999, n));
  }

  function numberOrNull(value) {
    if (value === '' || value === null || value === undefined) return null;
    var n = parseFloat(value);
    return isNaN(n) ? null : n;
  }

  function loadSession() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed.startLevel === 'number' && Array.isArray(parsed.runs)) {
          return parsed;
        }
      }
    } catch (e) {
      // localStorage unavailable or corrupt data - fall through to a fresh session
    }
    return createSession(clampLevel(document.getElementById('startLevel').value), 0);
  }

  function saveSession() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    } catch (e) {
      // Persistence is best-effort only; the session still works in-memory.
    }
  }

  function render() {
    var tbody = document.getElementById('runsTableBody');
    var table = document.getElementById('runsTable');
    var emptyState = document.getElementById('emptyState');

    tbody.innerHTML = '';

    if (session.runs.length === 0) {
      table.classList.add('hidden');
      emptyState.classList.remove('hidden');
    } else {
      table.classList.remove('hidden');
      emptyState.classList.add('hidden');

      for (var i = 0; i < session.runs.length; i++) {
        var stats = computeRunStats(session, i, XP_TABLE);
        var row = document.createElement('tr');

        var cells = [
          String(stats.runNumber),
          String(stats.level),
          formatPercent(stats.percentOfLevel),
          formatNumber(stats.xpGained),
          stats.kills != null ? formatNumber(stats.kills) : '-',
          stats.xpPerKill != null ? formatNumber(stats.xpPerKill) : '-',
        ];

        for (var c = 0; c < cells.length; c++) {
          var td = document.createElement('td');
          td.textContent = cells[c];
          row.appendChild(td);
        }

        var removeTd = document.createElement('td');
        var removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'remove-btn';
        removeBtn.textContent = 'remove';
        removeBtn.setAttribute('data-index', String(i));
        removeTd.appendChild(removeBtn);
        row.appendChild(removeTd);

        tbody.appendChild(row);
      }
    }

    var lastLevel = session.runs.length > 0 ? session.runs[session.runs.length - 1].level : session.startLevel;
    document.getElementById('runLevel').value = lastLevel;

    var summary = computeSummary(session, XP_TABLE);
    document.getElementById('summaryRuns').textContent = String(summary.runCount);
    document.getElementById('summaryTotalXp').textContent = formatNumber(summary.totalXp);
    document.getElementById('summaryAvgXp').textContent = formatNumber(summary.avgXpPerRun);
    document.getElementById('summaryLevelRange').textContent = summary.startLevel + ' -> ' + summary.endLevel;

    var killsRow = document.getElementById('summaryKillsRow');
    if (summary.hasKills) {
      killsRow.classList.remove('hidden');
      document.getElementById('summaryTotalKills').textContent = formatNumber(summary.totalKills);
      document.getElementById('summaryAvgKills').textContent = formatNumber(summary.avgKillsPerRun);
      document.getElementById('summaryAvgXpPerKill').textContent = formatNumber(summary.avgXpPerKill);
    } else {
      killsRow.classList.add('hidden');
    }
  }

  function handleAddRun() {
    var errorEl = document.getElementById('addRunError');
    var level = clampLevel(document.getElementById('runLevel').value);
    var percent = clampPercent(document.getElementById('runPercent').value);
    var xpIntoLevel = xpPerRunFromPercent(percent, level, XP_TABLE);
    var kills = numberOrNull(document.getElementById('runKills').value);

    if (!canAddRun(session, level, xpIntoLevel, XP_TABLE)) {
      errorEl.textContent = 'This entry must be further along than your last checkpoint.';
      errorEl.classList.remove('hidden');
      return;
    }

    errorEl.classList.add('hidden');
    addRun(session, level, xpIntoLevel, kills);
    saveSession();
    render();

    document.getElementById('runPercent').value = 0;
    document.getElementById('runKills').value = '';
  }

  function handleTableClick(event) {
    var target = event.target;
    if (target.classList.contains('remove-btn')) {
      var index = parseInt(target.getAttribute('data-index'), 10);
      removeRun(session, index);
      saveSession();
      render();
    }
  }

  function handleCopySummary() {
    var text = formatSummaryText(session, XP_TABLE);
    var statusEl = document.getElementById('copyStatus');

    function showCopied() {
      statusEl.textContent = 'Copied!';
      statusEl.classList.remove('hidden');
      setTimeout(function () { statusEl.classList.add('hidden'); }, 2000);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(showCopied, function () {
        statusEl.textContent = 'Could not copy automatically - select and copy the summary manually.';
        statusEl.classList.remove('hidden');
      });
    } else {
      statusEl.textContent = 'Clipboard not available in this browser.';
      statusEl.classList.remove('hidden');
    }
  }

  function handleClearSession() {
    if (!window.confirm('Clear this tracking session? This cannot be undone.')) {
      return;
    }
    session = createSession(clampLevel(document.getElementById('startLevel').value), 0);
    saveSession();
    render();
  }

  function handleStartChange() {
    var level = clampLevel(document.getElementById('startLevel').value);
    var percent = clampPercent(document.getElementById('startPercent').value);
    session.startLevel = level;
    session.startXpIntoLevel = xpPerRunFromPercent(percent, level, XP_TABLE);
    saveSession();
    render();
  }

  document.addEventListener('DOMContentLoaded', function () {
    session = loadSession();
    document.getElementById('startLevel').value = session.startLevel;
    document.getElementById('startPercent').value = Math.round(percentIntoLevel(session.startLevel, session.startXpIntoLevel, XP_TABLE) * 10) / 10;

    document.getElementById('startLevel').addEventListener('change', handleStartChange);
    document.getElementById('startPercent').addEventListener('change', handleStartChange);
    document.getElementById('addRunBtn').addEventListener('click', handleAddRun);
    document.getElementById('runsTableBody').addEventListener('click', handleTableClick);
    document.getElementById('copySummaryBtn').addEventListener('click', handleCopySummary);
    document.getElementById('clearSessionBtn').addEventListener('click', handleClearSession);

    render();
  });

  window.trackDebug = { getSession: function () { return session; }, clearSessionNoConfirm: function () {
    session = createSession(clampLevel(document.getElementById('startLevel').value), 0);
    saveSession();
    render();
  } }; // exposed for manual console verification (clearing without the confirm dialog)
})();
```

- [ ] **Step 2: Syntax-check**

Run: `node --check track.js`
Expected: no output, exit code 0

- [ ] **Step 3: Manual browser verification**

Serve the folder locally and open `track.html`:
1. Default Start (Level 96, 0%) shows "No runs logged yet."
2. Add a run: Level 96, 8%, Kills 10200 → row appears with correct XP gained (~8% of level 96's requirement) and XP/kill; summary updates (1 run, totals match, kills row visible).
3. Add a second run with no kills entered → row shows `-` for kills/XP-per-kill; summary's average-kills stays based only on the first run (not diluted by the missing one).
4. Try to add a run at or below the last checkpoint → inline error shown, no row added.
5. Click "Copy summary" → status shows "Copied!" (verify via `navigator.clipboard.readText()` in the console, or by checking the button's status text if clipboard permissions block read-back in automation).
6. Refresh the page → both runs are still there (restored from `localStorage`).
7. In the console, call `window.trackDebug.clearSessionNoConfirm()` → session resets to empty and `localStorage` is cleared (avoids triggering the real button's `confirm()` dialog during automated verification).
8. Confirm `index.html` and `track.html` nav links work both directions, and the previously-existing calculator on `index.html` still works (no regressions from the shared `style.css` additions).

- [ ] **Step 4: Commit**

```bash
git add track.js
git commit -m "Wire up Track My Runs DOM: add/remove runs, summary, copy, persistence"
```

---

## Self-Review Notes

- Spec coverage: data model/checkpoint math (Task 1), UI shape incl. nav/table/summary/actions (Task 2), persistence/copy/clear/live-render (Task 3). Error handling (level/percent clamps, add-run rejection, localStorage try/catch) covered across Tasks 1 and 3. Rollout constraint (no push until reviewed) restated in Global Constraints.
- No placeholders: every step has literal code.
- Type/signature consistency checked: `computeRunStats`/`computeSummary`/`formatSummaryText` signatures match between Task 1's definitions and Task 3's call sites; DOM ids match between Task 2's markup and Task 3's `getElementById` calls.
