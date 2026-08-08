# PoE 5-Way Leveling Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a static, dependency-free web app that estimates how many PoE 5-way runs are needed to go from a starting level/XP to a target level/XP.

**Architecture:** Four plain (non-module) browser scripts loaded via `<script>` tags in order — `data.js` (XP table) → `calc.js` (pure calculation functions) → `app.js` (DOM wiring) — plus `index.html`/`style.css`. `data.js` and `calc.js` use a `typeof module !== 'undefined'` export guard so they can also be `require()`'d from plain Node scripts for testing, with zero npm dependencies (Node's built-in `assert`).

**Tech Stack:** Vanilla HTML/CSS/JS, no build step, no framework, no npm packages. Node (already present, v24.18.0) used only as a dev-time test runner via `node tests/*.test.js`.

## Global Constraints

- No backend, no accounts, no persistence beyond the page load (per spec Non-goals).
- No build step — files must run directly as opened/served (per spec Architecture).
- `DOMAIN_MONSTER_LEVEL` is a fixed constant of `80`, not exposed in the UI (per spec: Experience penalty formula).
- Levels are clamped to the range [1, 100] (per spec: Error handling).
- All calculation is live/reactive on input change — no submit button (per spec: UI).

---

### Task 1: XP table data

**Files:**
- Create: `data.js`
- Test: `tests/data.test.js`

**Interfaces:**
- Produces: `XP_TABLE` — an array of length 101, where `XP_TABLE[level]` (for `level` 1–100) is the total cumulative experience required to reach that level. `XP_TABLE[0]` is unused (`null`). Exported via `module.exports = { XP_TABLE }` when `typeof module !== 'undefined'`; also a plain global `var XP_TABLE` for browser `<script>` use.

- [ ] **Step 1: Write the failing test**

Create `tests/data.test.js`:

```js
const assert = require('assert');
const { XP_TABLE } = require('../data.js');

assert.strictEqual(XP_TABLE.length, 101, 'table should have 101 entries (index 0 unused, 1-100 used)');
assert.strictEqual(XP_TABLE[1], 0, 'level 1 starts at 0 xp');
assert.strictEqual(XP_TABLE[2], 525, 'level 2 total xp');
assert.strictEqual(XP_TABLE[99], 3932818530, 'level 99 total xp');
assert.strictEqual(XP_TABLE[100], 4250334444, 'level 100 total xp');
assert.strictEqual(
  XP_TABLE[99] + 317515914,
  XP_TABLE[100],
  'level 99 total + level 99->100 delta must equal level 100 total'
);

console.log('data.test.js: all assertions passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/data.test.js`
Expected: throws `Error: Cannot find module '../data.js'` (file doesn't exist yet)

- [ ] **Step 3: Write `data.js`**

```js
var XP_TABLE = [
  null,
  0, 525, 1760, 3781, 7184, 12186, 19324, 29377, 43181, 61693,
  85990, 117506, 157384, 207736, 269997, 346462, 439268, 551295, 685171, 843709,
  1030734, 1249629, 1504995, 1800847, 2142652, 2535122, 2984677, 3496798, 4080655, 4742836,
  5490247, 6334393, 7283446, 8384398, 9541110, 10874351, 12361842, 14018289, 15859432, 17905634,
  20171471, 22679999, 25456123, 28517857, 31897771, 35621447, 39721017, 44225461, 49176560, 54607467,
  60565335, 67094245, 74247659, 82075627, 90631041, 99984974, 110197515, 121340161, 133497202, 146749362,
  161191120, 176922628, 194049893, 212684946, 232956711, 255001620, 278952403, 304972236, 333233648, 363906163,
  397194041, 433312945, 472476370, 514937180, 560961898, 610815862, 664824416, 723298169, 786612664, 855129128,
  929261318, 1009443795, 1096169525, 1189918242, 1291270350, 1400795257, 1519130326, 1646943474, 1784977296, 1934009687,
  2094900291, 2268549086, 2455921256, 2658074992, 2876116901, 3111280300, 3364828162, 3638186694, 3932818530, 4250334444
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { XP_TABLE };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/data.test.js`
Expected: prints `data.test.js: all assertions passed`

- [ ] **Step 5: Commit**

```bash
git add data.js tests/data.test.js
git commit -m "Add PoE 1-100 XP table with reconciliation test"
```

---

### Task 2: Pure calculation logic

**Files:**
- Create: `calc.js`
- Test: `tests/calc.test.js`

**Interfaces:**
- Consumes: `XP_TABLE` from Task 1 (passed as a parameter, e.g. `xpTable` — `calc.js` does NOT read the global directly, so it stays independently testable).
- Produces (all attached to `module.exports` when in Node, and as plain globals in-browser):
  - `safeZone(level) -> number`
  - `penaltyMultiplier(level, monsterLevel) -> number` (floored at 0.01)
  - `xpToNextLevel(level, xpTable) -> number` (0 at level 100)
  - `levelFromTotalXp(totalXp, xpTable) -> number`
  - `xpPerRunAt(level, refLevel, xpPerRunAtRef, monsterLevel) -> number`
  - `xpPerRunFromPercent(percent, level, xpTable) -> number` (`percent` is e.g. `9` for 9%)
  - `PRESETS` — `{ casual: 0.06, average: 0.09, juiced: 0.13 }`
  - `xpPerRunAtRefFromPreset(presetKey, xpTable) -> number` (always references level 99's xp-to-100)
  - `simulateRuns({ startLevel, startXpIntoLevel, targetLevel, targetXpIntoLevel, refLevel, xpPerRunAtRef, xpTable, monsterLevel }) -> { runs, xpGap, error }`
  - `DOMAIN_MONSTER_LEVEL` = `80`

- [ ] **Step 1: Write the failing test**

Create `tests/calc.test.js`:

```js
const assert = require('assert');
const { XP_TABLE } = require('../data.js');
const {
  safeZone, penaltyMultiplier, xpToNextLevel, levelFromTotalXp,
  xpPerRunAt, xpPerRunFromPercent, PRESETS, xpPerRunAtRefFromPreset,
  simulateRuns, DOMAIN_MONSTER_LEVEL,
} = require('../calc.js');

// safeZone
assert.strictEqual(safeZone(1), 3);
assert.strictEqual(safeZone(60), 6);
assert.strictEqual(safeZone(96), 9);

// penaltyMultiplier: inside safe zone => no penalty (1.0)
assert.strictEqual(penaltyMultiplier(80, 80), 1);
assert.strictEqual(penaltyMultiplier(90, 88), 1); // diff 2, safezone 8 -> still inside

// penaltyMultiplier: far outside safe zone => heavily penalized, floored at 0.01
const farPenalty = penaltyMultiplier(99, 60);
assert.ok(farPenalty < 0.05 && farPenalty >= 0.01, `expected small floored penalty, got ${farPenalty}`);

// penaltyMultiplier decreases as level moves away from monster level
const near = penaltyMultiplier(85, 80);
const far = penaltyMultiplier(99, 80);
assert.ok(far <= near, 'penalty should not increase further from monster level');

// xpToNextLevel
assert.strictEqual(xpToNextLevel(99, XP_TABLE), 317515914);
assert.strictEqual(xpToNextLevel(100, XP_TABLE), 0);

// levelFromTotalXp
assert.strictEqual(levelFromTotalXp(0, XP_TABLE), 1);
assert.strictEqual(levelFromTotalXp(XP_TABLE[99], XP_TABLE), 99);
assert.strictEqual(levelFromTotalXp(XP_TABLE[99] + 1, XP_TABLE), 99);
assert.strictEqual(levelFromTotalXp(XP_TABLE[100], XP_TABLE), 100);

// xpPerRunFromPercent
assert.strictEqual(xpPerRunFromPercent(9, 99, XP_TABLE), 0.09 * 317515914);

// xpPerRunAt: at the reference level itself, returns the reference value unchanged
const refVal = xpPerRunAt(99, 99, 1000000, DOMAIN_MONSTER_LEVEL);
assert.strictEqual(refVal, 1000000);

// PRESETS + xpPerRunAtRefFromPreset
assert.strictEqual(PRESETS.average, 0.09);
assert.strictEqual(xpPerRunAtRefFromPreset('average', XP_TABLE), 0.09 * 317515914);

// simulateRuns: basic sanity - target after start requires > 0 runs
const result = simulateRuns({
  startLevel: 90, startXpIntoLevel: 0,
  targetLevel: 91, targetXpIntoLevel: 0,
  refLevel: 99, xpPerRunAtRef: xpPerRunAtRefFromPreset('average', XP_TABLE),
  xpTable: XP_TABLE, monsterLevel: DOMAIN_MONSTER_LEVEL,
});
assert.ok(result.runs > 0, 'should need at least 1 run to gain a level');
assert.strictEqual(result.xpGap, XP_TABLE[91] - XP_TABLE[90]);
assert.strictEqual(result.error, undefined);

// simulateRuns: target at or before start yields an error, 0 runs
const bad = simulateRuns({
  startLevel: 91, startXpIntoLevel: 0,
  targetLevel: 90, targetXpIntoLevel: 0,
  refLevel: 99, xpPerRunAtRef: 1000,
  xpTable: XP_TABLE, monsterLevel: DOMAIN_MONSTER_LEVEL,
});
assert.strictEqual(bad.runs, 0);
assert.strictEqual(bad.error, 'target is at or before start');

// simulateRuns: 90->100 run count should be in a plausible ballpark
// (order of magnitude check against the researched ~10-30 runs for 99->100 alone)
const bigRun = simulateRuns({
  startLevel: 90, startXpIntoLevel: 0,
  targetLevel: 100, targetXpIntoLevel: 0,
  refLevel: 99, xpPerRunAtRef: xpPerRunAtRefFromPreset('average', XP_TABLE),
  xpTable: XP_TABLE, monsterLevel: DOMAIN_MONSTER_LEVEL,
});
assert.ok(bigRun.runs > 5 && bigRun.runs < 500, `expected a plausible run count, got ${bigRun.runs}`);

console.log('calc.test.js: all assertions passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/calc.test.js`
Expected: `Error: Cannot find module '../calc.js'`

- [ ] **Step 3: Write `calc.js`**

```js
var DOMAIN_MONSTER_LEVEL = 80;

var PRESETS = {
  casual: 0.06,
  average: 0.09,
  juiced: 0.13,
};

function safeZone(level) {
  return Math.floor(3 + level / 16);
}

function effectiveDifference(level, monsterLevel) {
  return Math.max(Math.abs(level - monsterLevel) - safeZone(level), 0);
}

function penaltyMultiplier(level, monsterLevel) {
  var diff = effectiveDifference(level, monsterLevel);
  var raw = Math.pow((level + 5) / (level + 5 + Math.pow(diff, 2.5)), 1.5);
  return Math.max(raw, 0.01);
}

function xpToNextLevel(level, xpTable) {
  if (level >= 100) return 0;
  return xpTable[level + 1] - xpTable[level];
}

function levelFromTotalXp(totalXp, xpTable) {
  var level = 1;
  for (var l = 1; l <= 100; l++) {
    if (xpTable[l] <= totalXp) {
      level = l;
    } else {
      break;
    }
  }
  return level;
}

function xpPerRunAt(level, refLevel, xpPerRunAtRef, monsterLevel) {
  var refMult = penaltyMultiplier(refLevel, monsterLevel);
  var mult = penaltyMultiplier(level, monsterLevel);
  return xpPerRunAtRef * (mult / refMult);
}

function xpPerRunFromPercent(percent, level, xpTable) {
  return (percent / 100) * xpToNextLevel(level, xpTable);
}

function xpPerRunAtRefFromPreset(presetKey, xpTable) {
  return PRESETS[presetKey] * xpToNextLevel(99, xpTable);
}

function simulateRuns(opts) {
  var startLevel = opts.startLevel;
  var startXpIntoLevel = opts.startXpIntoLevel || 0;
  var targetLevel = opts.targetLevel;
  var targetXpIntoLevel = opts.targetXpIntoLevel || 0;
  var refLevel = opts.refLevel;
  var xpPerRunAtRef = opts.xpPerRunAtRef;
  var xpTable = opts.xpTable;
  var monsterLevel = opts.monsterLevel || DOMAIN_MONSTER_LEVEL;

  var startTotalXp = xpTable[startLevel] + startXpIntoLevel;
  var targetTotalXp = xpTable[targetLevel] + targetXpIntoLevel;

  if (targetTotalXp <= startTotalXp) {
    return { runs: 0, xpGap: 0, error: 'target is at or before start' };
  }

  var currentTotalXp = startTotalXp;
  var runs = 0;
  var maxRuns = 1000000;

  while (currentTotalXp < targetTotalXp && runs < maxRuns) {
    var currentLevel = levelFromTotalXp(currentTotalXp, xpTable);
    var perRun = xpPerRunAt(currentLevel, refLevel, xpPerRunAtRef, monsterLevel);
    currentTotalXp += perRun;
    runs += 1;
  }

  return { runs: runs, xpGap: targetTotalXp - startTotalXp };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DOMAIN_MONSTER_LEVEL: DOMAIN_MONSTER_LEVEL,
    PRESETS: PRESETS,
    safeZone: safeZone,
    penaltyMultiplier: penaltyMultiplier,
    xpToNextLevel: xpToNextLevel,
    levelFromTotalXp: levelFromTotalXp,
    xpPerRunAt: xpPerRunAt,
    xpPerRunFromPercent: xpPerRunFromPercent,
    xpPerRunAtRefFromPreset: xpPerRunAtRefFromPreset,
    simulateRuns: simulateRuns,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/calc.test.js`
Expected: prints `calc.test.js: all assertions passed`

- [ ] **Step 5: Commit**

```bash
git add calc.js tests/calc.test.js
git commit -m "Add pure calculation logic (penalty formula, xp-per-run scaling, run simulation)"
```

---

### Task 3: Static page structure and styling

**Files:**
- Create: `index.html`
- Create: `style.css`

**Interfaces:**
- Produces: DOM elements with the exact `id` attributes Task 4's `app.js` will bind to:
  - `#startLevel`, `#startXp`, `#startPercentToggle` (checkbox), `#startPercent`
  - `#targetLevel`, `#targetXp`, `#targetPercentToggle` (checkbox), `#targetPercent`
  - `#efficiency` (select: `casual`/`average`/`juiced`)
  - `#advancedDetails` (a `<details>`), `#advancedSource` (select: `preset`/`xpAmount`/`percent`)
  - `#advancedRefLevel`, `#advancedXpAmount`, `#advancedPercent` (inputs, only relevant ones shown per `#advancedSource`)
  - `#resultRuns`, `#resultDetail`, `#resultError`
- Loads scripts in order: `data.js`, `calc.js`, `app.js` (app.js created in Task 4 — reference it now so the `<script>` tag is already correct).

- [ ] **Step 1: Write `index.html`**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>PoE 5-Way Leveling Calculator</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <h1>PoE 5-Way Leveling Calculator</h1>
    <p class="subtitle">Estimate how many 5-way runs you need to reach a target level.</p>

    <section class="card">
      <h2>Start</h2>
      <label for="startLevel">Level</label>
      <input type="number" id="startLevel" min="1" max="100" value="90">

      <label>
        <input type="checkbox" id="startPercentToggle">
        Enter progress as % into level instead of raw XP
      </label>

      <div id="startXpRow">
        <label for="startXp">XP into level (optional)</label>
        <input type="number" id="startXp" min="0" value="0">
      </div>

      <div id="startPercentRow" class="hidden">
        <label for="startPercent">% into level</label>
        <input type="number" id="startPercent" min="0" max="99.999" step="0.1" value="0">
      </div>
    </section>

    <section class="card">
      <h2>Target</h2>
      <label for="targetLevel">Level</label>
      <input type="number" id="targetLevel" min="1" max="100" value="100">

      <label>
        <input type="checkbox" id="targetPercentToggle">
        Enter progress as % into level instead of raw XP
      </label>

      <div id="targetXpRow">
        <label for="targetXp">XP into level (optional)</label>
        <input type="number" id="targetXp" min="0" value="0">
      </div>

      <div id="targetPercentRow" class="hidden">
        <label for="targetPercent">% into level</label>
        <input type="number" id="targetPercent" min="0" max="99.999" step="0.1" value="0">
      </div>
    </section>

    <section class="card">
      <h2>Efficiency</h2>
      <label for="efficiency">Assumed 5-way strength</label>
      <select id="efficiency">
        <option value="casual">Casual</option>
        <option value="average" selected>Average</option>
        <option value="juiced">Juiced</option>
      </select>

      <details id="advancedDetails">
        <summary>Advanced: calibrate from a run you tracked yourself</summary>

        <label for="advancedSource">Source</label>
        <select id="advancedSource">
          <option value="preset" selected>Use efficiency preset above</option>
          <option value="xpAmount">I know my XP per run</option>
          <option value="percent">I tracked % gained in a run</option>
        </select>

        <div id="advancedRefLevelRow" class="hidden">
          <label for="advancedRefLevel">Level you measured this at</label>
          <input type="number" id="advancedRefLevel" min="1" max="100" value="90">
        </div>

        <div id="advancedXpAmountRow" class="hidden">
          <label for="advancedXpAmount">XP gained per run</label>
          <input type="number" id="advancedXpAmount" min="0" value="0">
        </div>

        <div id="advancedPercentRow" class="hidden">
          <label for="advancedPercent">% of level gained per run</label>
          <input type="number" id="advancedPercent" min="0" max="100" step="0.1" value="22">
        </div>
      </details>
    </section>

    <section class="card result">
      <h2>Result</h2>
      <div id="resultError" class="error hidden"></div>
      <div id="resultRuns" class="runs">-</div>
      <div id="resultDetail" class="detail"></div>
    </section>

    <p class="disclaimer">Estimate only &mdash; actual 5-way XP varies with party size, juice, and RNG.</p>
  </main>

  <script src="data.js"></script>
  <script src="calc.js"></script>
  <script src="app.js"></script>
</body>
</html>
```

- [ ] **Step 2: Write `style.css`**

```css
:root {
  color-scheme: light dark;
  --bg: #14161a;
  --card-bg: #1e2126;
  --text: #e8e8ea;
  --muted: #9a9ea6;
  --accent: #d4a13d;
  --error: #e05c5c;
  --border: #2c3038;
}

* { box-sizing: border-box; }

body {
  background: var(--bg);
  color: var(--text);
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
  margin: 0;
  padding: 2rem 1rem 4rem;
}

main {
  max-width: 32rem;
  margin: 0 auto;
}

h1 {
  font-size: 1.5rem;
  margin-bottom: 0.25rem;
}

.subtitle {
  color: var(--muted);
  margin-top: 0;
  margin-bottom: 1.5rem;
}

.card {
  background: var(--card-bg);
  border: 1px solid var(--border);
  border-radius: 0.5rem;
  padding: 1rem 1.25rem;
  margin-bottom: 1rem;
}

.card h2 {
  font-size: 1rem;
  margin-top: 0;
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

label {
  display: block;
  margin-top: 0.75rem;
  margin-bottom: 0.25rem;
  font-size: 0.9rem;
}

input[type="number"], select {
  width: 100%;
  padding: 0.5rem;
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 0.25rem;
  color: var(--text);
  font-size: 1rem;
}

input[type="checkbox"] {
  width: auto;
  margin-right: 0.4rem;
}

.hidden {
  display: none;
}

details {
  margin-top: 1rem;
}

summary {
  cursor: pointer;
  color: var(--accent);
  font-size: 0.9rem;
}

.result .runs {
  font-size: 2.5rem;
  font-weight: 700;
  color: var(--accent);
}

.result .detail {
  color: var(--muted);
  font-size: 0.9rem;
  margin-top: 0.5rem;
  line-height: 1.5;
}

.error {
  color: var(--error);
  font-size: 0.9rem;
  margin-bottom: 0.5rem;
}

.disclaimer {
  color: var(--muted);
  font-size: 0.8rem;
  text-align: center;
}
```

- [ ] **Step 3: Commit**

```bash
git add index.html style.css
git commit -m "Add page structure and styling"
```

(No automated test for this task — it's static markup with no logic. Task 4 exercises it.)

---

### Task 4: DOM wiring

**Files:**
- Create: `app.js`

**Interfaces:**
- Consumes: `XP_TABLE` (global, from `data.js`), and from `calc.js` (globals): `xpToNextLevel`, `xpPerRunAt`, `xpPerRunFromPercent`, `xpPerRunAtRefFromPreset`, `PRESETS`, `simulateRuns`, `DOMAIN_MONSTER_LEVEL`. Reads the DOM element ids defined in Task 3.
- Produces: no exports — this is the entry point that wires everything to the page. Attaches `input`/`change` listeners that call a `recompute()` function on every relevant field.

- [ ] **Step 1: Write `app.js`**

```js
(function () {
  function clampLevel(value) {
    var n = parseInt(value, 10);
    if (isNaN(n)) return 1;
    return Math.max(1, Math.min(100, n));
  }

  function numberOr(value, fallback) {
    var n = parseFloat(value);
    return isNaN(n) ? fallback : n;
  }

  function resolveXpIntoLevel(level, xpField, percentField, usePercent) {
    if (usePercent) {
      var pct = numberOr(percentField.value, 0);
      return xpPerRunFromPercent(pct, level, XP_TABLE);
    }
    return numberOr(xpField.value, 0);
  }

  function setupToggle(toggleEl, xpRowEl, percentRowEl) {
    toggleEl.addEventListener('change', function () {
      if (toggleEl.checked) {
        xpRowEl.classList.add('hidden');
        percentRowEl.classList.remove('hidden');
      } else {
        xpRowEl.classList.remove('hidden');
        percentRowEl.classList.add('hidden');
      }
      recompute();
    });
  }

  function setupAdvancedSource() {
    var sourceEl = document.getElementById('advancedSource');
    var refRow = document.getElementById('advancedRefLevelRow');
    var xpRow = document.getElementById('advancedXpAmountRow');
    var pctRow = document.getElementById('advancedPercentRow');

    function update() {
      var v = sourceEl.value;
      refRow.classList.toggle('hidden', v === 'preset');
      xpRow.classList.toggle('hidden', v !== 'xpAmount');
      pctRow.classList.toggle('hidden', v !== 'percent');
      recompute();
    }

    sourceEl.addEventListener('change', update);
    update();
  }

  function resolveReference() {
    var source = document.getElementById('advancedSource').value;

    if (source === 'xpAmount') {
      var refLevel = clampLevel(document.getElementById('advancedRefLevel').value);
      var xpAmount = numberOr(document.getElementById('advancedXpAmount').value, 0);
      return { refLevel: refLevel, xpPerRunAtRef: xpAmount };
    }

    if (source === 'percent') {
      var refLevel2 = clampLevel(document.getElementById('advancedRefLevel').value);
      var pct = numberOr(document.getElementById('advancedPercent').value, 0);
      return { refLevel: refLevel2, xpPerRunAtRef: xpPerRunFromPercent(pct, refLevel2, XP_TABLE) };
    }

    var presetKey = document.getElementById('efficiency').value;
    return { refLevel: 99, xpPerRunAtRef: xpPerRunAtRefFromPreset(presetKey, XP_TABLE) };
  }

  function formatNumber(n) {
    return Math.round(n).toLocaleString('en-US');
  }

  function recompute() {
    var errorEl = document.getElementById('resultError');
    var runsEl = document.getElementById('resultRuns');
    var detailEl = document.getElementById('resultDetail');

    var startLevel = clampLevel(document.getElementById('startLevel').value);
    var targetLevel = clampLevel(document.getElementById('targetLevel').value);

    var startUsesPercent = document.getElementById('startPercentToggle').checked;
    var targetUsesPercent = document.getElementById('targetPercentToggle').checked;

    var startXpIntoLevel = resolveXpIntoLevel(
      startLevel,
      document.getElementById('startXp'),
      document.getElementById('startPercent'),
      startUsesPercent
    );
    var targetXpIntoLevel = resolveXpIntoLevel(
      targetLevel,
      document.getElementById('targetXp'),
      document.getElementById('targetPercent'),
      targetUsesPercent
    );

    var ref = resolveReference();

    var result = simulateRuns({
      startLevel: startLevel,
      startXpIntoLevel: startXpIntoLevel,
      targetLevel: targetLevel,
      targetXpIntoLevel: targetXpIntoLevel,
      refLevel: ref.refLevel,
      xpPerRunAtRef: ref.xpPerRunAtRef,
      xpTable: XP_TABLE,
      monsterLevel: DOMAIN_MONSTER_LEVEL,
    });

    if (result.error) {
      errorEl.textContent = result.error === 'target is at or before start'
        ? 'Target must be after start (by level or XP).'
        : result.error;
      errorEl.classList.remove('hidden');
      runsEl.textContent = '-';
      detailEl.textContent = '';
      return;
    }

    errorEl.classList.add('hidden');
    runsEl.textContent = '≈ ' + result.runs + ' runs';

    var xpAtStart = xpPerRunAt(startLevel, ref.refLevel, ref.xpPerRunAtRef, DOMAIN_MONSTER_LEVEL);
    var xpAtTarget = xpPerRunAt(targetLevel, ref.refLevel, ref.xpPerRunAtRef, DOMAIN_MONSTER_LEVEL);

    detailEl.textContent =
      'Total XP needed: ' + formatNumber(result.xpGap) +
      '. Assumed XP/run: ~' + formatNumber(xpAtStart) + ' at level ' + startLevel +
      ', ~' + formatNumber(xpAtTarget) + ' at level ' + targetLevel + '.';
  }

  document.addEventListener('DOMContentLoaded', function () {
    setupToggle(
      document.getElementById('startPercentToggle'),
      document.getElementById('startXpRow'),
      document.getElementById('startPercentRow')
    );
    setupToggle(
      document.getElementById('targetPercentToggle'),
      document.getElementById('targetXpRow'),
      document.getElementById('targetPercentRow')
    );
    setupAdvancedSource();

    var inputs = document.querySelectorAll('input, select');
    inputs.forEach(function (el) {
      el.addEventListener('input', recompute);
      el.addEventListener('change', recompute);
    });

    recompute();
  });

  window.recompute = recompute; // exposed for manual console verification
})();
```

- [ ] **Step 2: Syntax-check (no DOM available in Node, so this is a parse-only smoke test)**

Run: `node --check app.js`
Expected: no output, exit code 0

- [ ] **Step 3: Manual browser verification**

Open `index.html` directly in a browser (double-click it, or `start index.html` on Windows) and check:
1. Default inputs (start 90 / target 100 / Average) show a runs count and detail line, no error.
2. Set Target Level to 80 (below start 90) → error message appears, runs area shows `-`.
3. Check the "% into level" toggle for Start → the raw-XP row hides, the percent row shows, and changing the percent updates the result.
4. Open the "Advanced" details, switch Source to "I tracked % gained in a run", enter 9% at level 99 → result should roughly match the Average preset result for an equivalent 99→100 scenario (both are calibrated the same way).

- [ ] **Step 4: Commit**

```bash
git add app.js
git commit -m "Wire up DOM: inputs, toggles, advanced calibration, live result"
```

---

### Task 5: README with hosting instructions

**Files:**
- Create: `README.md`

**Interfaces:** None (documentation only).

- [ ] **Step 1: Write `README.md`**

```markdown
# PoE 5-Way Leveling Calculator

A static, no-backend calculator that estimates how many Path of Exile
5-way runs (Domain of Timeless Conflict) you need to go from a starting
level/XP to a target level/XP.

Estimate only — actual 5-way XP varies with party size, juice, and RNG.
Use the Advanced panel to calibrate against a run you've personally
tracked for a more accurate number.

## Run locally

No build step. Open `index.html` directly in a browser, or serve the
folder with any static file server.

## Tests

Pure calculation logic has Node-based tests (no framework, uses the
built-in `assert` module):

\`\`\`
node tests/data.test.js
node tests/calc.test.js
\`\`\`

## Hosting (free)

This is a static site, so GitHub Pages works with zero cost:

1. Push this repo to GitHub.
2. Repo Settings → Pages → Source: deploy from the `main` branch, root folder.
3. Your live URL will be `https://<username>.github.io/<repo>/`.
```

- [ ] **Step 2: Commit**

```bash
git add README.md
git commit -m "Add README with local run and hosting instructions"
```

---

## Self-Review Notes

- Spec coverage: XP table (Task 1), penalty formula + scaling + simulation (Task 2), UI shape incl. presets/advanced/percent toggle (Tasks 3-4), error handling for target-before-start and non-numeric inputs (Task 4's `clampLevel`/`numberOr`/error branch), hosting docs (Task 5). All spec sections have a task.
- No placeholders: every step has literal code, no "add error handling" style steps.
- Type/signature consistency checked across tasks: `simulateRuns` options object, `xpPerRunAt` argument order, and DOM element ids are identical between the Task 3 producer and Task 4 consumer.
