# Delve Boss EV Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a third static page, `ev.html`, that estimates expected value per Delve-boss run from user-supplied item prices and editable, community-sourced default drop rates.

**Architecture:** One new file `ev.js` holds both the static boss/item data (hardcoded from the spec's sourced table) and pure calculation functions (Node-testable via the same `typeof module` export guard as `calc.js`/`track.js`), plus a DOM-wiring IIFE guarded the same way `track.js`'s is (`if (typeof document === 'undefined') return;`). `ev.html` reuses the existing `.card`/`.runs-table`/`.detail`/`.note` styles from `style.css` — no new CSS is expected to be needed. All three pages' nav gets a third link.

**Tech Stack:** Same as the rest of the site — vanilla HTML/CSS/JS, no build step, no dependencies.

## Global Constraints

- No backend, no persistence (per spec Non-goals) — unlike Track My Runs, this page does not use `localStorage`.
- The divine exchange-rate input starts blank with a placeholder only — never a hardcoded "real" current value (per spec: UI, Exchange rate card).
- Blank/invalid numeric inputs (rate, price, exchange rate, run count) always resolve to 0 and never throw or produce `NaN` (per spec: Calculation, Error handling).
- **Do not push to `main`/live until the user has reviewed it running locally** (per spec: Hosting / rollout).

---

### Task 1: Boss/item data and pure calculation functions

**Files:**
- Create: `ev.js` (this task adds only the data + pure-logic portion — Task 3 appends DOM wiring to the same file)
- Test: `tests/ev.test.js`

**Interfaces:**
- Produces (exported via `module.exports` in Node, plain declarations as browser globals):
  - `BOSSES` — array of `{ id, name, items: [{ name, rate, preliminary? }] }`. `rate` is a percentage number or `null` when no sampled data exists. `preliminary: true` marks the one wiki-flagged uncertain rate (Kurgal's Zorath's Eye of the Inevitable).
  - `getBossById(id) -> boss object or null`
  - `chaosValue(amount, currency, divineToChaosRate) -> number` (chaos-equivalent, 0 on any invalid/blank input)
  - `itemEV(ratePercent, chaosPrice) -> number`
  - `bossTotalEV(itemEVs: number[]) -> number`

- [ ] **Step 1: Write the failing test**

Create `tests/ev.test.js`:

```js
const assert = require('assert');
const { BOSSES, getBossById, chaosValue, itemEV, bossTotalEV } = require('../ev.js');

function closeTo(a, b, msg) {
  assert.ok(Math.abs(a - b) < 1e-9, (msg || '') + ` (${a} vs ${b})`);
}

// BOSSES data shape
assert.strictEqual(BOSSES.length, 3);
assert.ok(BOSSES.some(function (b) { return b.id === 'aul'; }));
assert.ok(BOSSES.some(function (b) { return b.id === 'ahuatotli'; }));
assert.ok(BOSSES.some(function (b) { return b.id === 'kurgal'; }));

var aul = getBossById('aul');
assert.strictEqual(aul.name, "Aul, the Crystal King");
var uprising = aul.items.filter(function (it) { return it.name === "Aul's Uprising"; })[0];
assert.strictEqual(uprising.rate, 61);
var desecrated = aul.items.filter(function (it) { return it.name === 'Desecrated Virtue'; })[0];
assert.strictEqual(desecrated.rate, null);

var kurgal = getBossById('kurgal');
var zorath = kurgal.items.filter(function (it) { return it.name === "Zorath's Eye of the Inevitable"; })[0];
assert.strictEqual(zorath.rate, 50);
assert.strictEqual(zorath.preliminary, true);

assert.strictEqual(getBossById('nonexistent'), null);

// chaosValue
assert.strictEqual(chaosValue('10', 'chaos', ''), 10);
assert.strictEqual(chaosValue('2', 'divine', '150'), 300);
assert.strictEqual(chaosValue('2', 'divine', ''), 0, 'blank exchange rate contributes 0, not NaN');
assert.strictEqual(chaosValue('', 'chaos', ''), 0);
assert.strictEqual(chaosValue('-5', 'chaos', ''), 0, 'negative price treated as 0');

// itemEV
assert.strictEqual(itemEV(61, 100), 61);
assert.strictEqual(itemEV('', 100), 0, 'blank rate treated as 0');
assert.strictEqual(itemEV(50, ''), 0, 'blank price treated as 0');
assert.strictEqual(itemEV(10, 50), 5);

// bossTotalEV
var rates = [61, 15, 8, 8, 8, 16];
var evs = rates.map(function (r) { return itemEV(r, 10); });
closeTo(bossTotalEV(evs), rates.reduce(function (s, r) { return s + r; }, 0) / 100 * 10);
assert.strictEqual(bossTotalEV([]), 0);

console.log('ev.test.js: all assertions passed');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node tests/ev.test.js`
Expected: `Error: Cannot find module '../ev.js'`

- [ ] **Step 3: Write the data + logic portion of `ev.js`**

```js
var BOSSES = [
  {
    id: 'aul',
    name: "Aul, the Crystal King",
    items: [
      { name: "Aul's Uprising", rate: 61 },
      { name: "Luminous Trove", rate: 16 },
      { name: "Crown of the Tyrant", rate: 15 },
      { name: "Ahkeli's Meadow", rate: 8 },
      { name: "Uzaza's Valley", rate: 8 },
      { name: "Putembo's Mountain", rate: 8 },
      { name: "Desecrated Virtue", rate: null },
    ],
  },
  {
    id: 'ahuatotli',
    name: "Ahuatotli, the Blind",
    items: [
      { name: "Cerberus Limb", rate: 60 },
      { name: "Curiosity", rate: 40 },
      { name: "Doryani's Machinarium", rate: 16 },
      { name: "Ahkeli's Mountain", rate: 8 },
      { name: "Uzaza's Meadow", rate: 8 },
      { name: "Putembo's Valley", rate: 8 },
    ],
  },
  {
    id: 'kurgal',
    name: "Kurgal, the Blackblooded",
    items: [
      { name: "Hale Negator (1 socket)", rate: 40 },
      { name: "Misery in Darkness", rate: 20 },
      { name: "Hale Negator (2 socket)", rate: 10 },
      { name: "Command of the Pit (1 socket)", rate: 15 },
      { name: "Command of the Pit (2 socket)", rate: 5 },
      { name: "Ahkeli's Valley", rate: 10 },
      { name: "Uzaza's Mountain", rate: 10 },
      { name: "Putembo's Meadow", rate: 10 },
      { name: "Zorath's Eye of the Inevitable", rate: 50, preliminary: true },
    ],
  },
];

function getBossById(id) {
  for (var i = 0; i < BOSSES.length; i++) {
    if (BOSSES[i].id === id) return BOSSES[i];
  }
  return null;
}

function toNonNegativeNumber(value) {
  var n = parseFloat(value);
  if (isNaN(n) || n < 0) return 0;
  return n;
}

function chaosValue(amount, currency, divineToChaosRate) {
  var n = toNonNegativeNumber(amount);
  if (currency === 'divine') {
    return n * toNonNegativeNumber(divineToChaosRate);
  }
  return n;
}

function itemEV(ratePercent, chaosPrice) {
  var r = toNonNegativeNumber(ratePercent);
  var p = toNonNegativeNumber(chaosPrice);
  return (r / 100) * p;
}

function bossTotalEV(itemEVs) {
  var total = 0;
  for (var i = 0; i < itemEVs.length; i++) {
    total += itemEVs[i];
  }
  return total;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    BOSSES: BOSSES,
    getBossById: getBossById,
    chaosValue: chaosValue,
    itemEV: itemEV,
    bossTotalEV: bossTotalEV,
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `node tests/ev.test.js`
Expected: prints `ev.test.js: all assertions passed`

- [ ] **Step 5: Commit**

```bash
git add ev.js tests/ev.test.js
git commit -m "Add Delve boss/item drop-rate data and EV calculation logic"
```

---

### Task 2: Page structure and nav updates

**Files:**
- Create: `ev.html`
- Modify: `index.html` (nav: add third link)
- Modify: `track.html` (nav: add third link)

**Interfaces:**
- Produces DOM ids Task 3 binds to: `#bossSelect`, `#divineRate`, `#itemsTableBody`, `#totalEvPerRun`, `#runCount`, `#totalEvForRuns`.
- Loads scripts in order: `data.js` is **not** needed here (this page has no PoE-level XP dependency); load `ev.js` directly.
- Reuses existing CSS classes only (`.card`, `.runs-table`, `.detail`, `.note`, `.disclaimer`, `.pagenav`) — no new stylesheet rules expected.

- [ ] **Step 1: Update the nav on `index.html`**

Change:
```html
    <nav class="pagenav">
      <a href="index.html" class="active">Calculator</a>
      <a href="track.html">Track My Runs</a>
    </nav>
```
to:
```html
    <nav class="pagenav">
      <a href="index.html" class="active">Calculator</a>
      <a href="track.html">Track My Runs</a>
      <a href="ev.html">Delve Boss EV</a>
    </nav>
```

- [ ] **Step 2: Update the nav on `track.html`**

Change:
```html
    <nav class="pagenav">
      <a href="index.html">Calculator</a>
      <a href="track.html" class="active">Track My Runs</a>
    </nav>
```
to:
```html
    <nav class="pagenav">
      <a href="index.html">Calculator</a>
      <a href="track.html" class="active">Track My Runs</a>
      <a href="ev.html">Delve Boss EV</a>
    </nav>
```

- [ ] **Step 3: Write `ev.html`**

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Delve Boss EV Calculator — PoE 5-Way Calculator</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <nav class="pagenav">
      <a href="index.html">Calculator</a>
      <a href="track.html">Track My Runs</a>
      <a href="ev.html" class="active">Delve Boss EV</a>
    </nav>

    <h1>Delve Boss EV Calculator</h1>
    <p class="subtitle">Estimate the expected value of farming a Delve unique boss, using your own item prices.</p>

    <section class="card">
      <h2>Boss</h2>
      <label for="bossSelect">Select boss</label>
      <select id="bossSelect"></select>
    </section>

    <section class="card">
      <h2>Exchange Rate</h2>
      <label for="divineRate">1 Divine = ___ Chaos</label>
      <input type="number" id="divineRate" min="0" step="1" placeholder="e.g. 150">
      <p class="note">Leave blank if you're pricing everything in chaos.</p>
    </section>

    <section class="card">
      <h2>Items</h2>
      <table class="runs-table" id="itemsTable">
        <thead>
          <tr>
            <th>Item</th>
            <th>Drop rate %</th>
            <th>Price</th>
            <th>Currency</th>
            <th>EV</th>
          </tr>
        </thead>
        <tbody id="itemsTableBody"></tbody>
      </table>
      <p class="note">* no sampled rate data for this item &mdash; enter your own estimate. &dagger; wiki-flagged as a preliminary estimate only.</p>
    </section>

    <section class="card result">
      <h2>Result</h2>
      <div class="detail">Total EV per run: <span id="totalEvPerRun">0 c</span></div>

      <label for="runCount">Number of runs</label>
      <input type="number" id="runCount" min="0" step="1" value="1">

      <div class="detail">Total EV for that many runs: <span id="totalEvForRuns">0 c</span></div>
    </section>

    <p class="disclaimer">
      Estimate only &mdash; real drop rates aren't published by the game. Defaults come from a
      community sample (n=100 kills/boss, patch 3.25.0) via
      <a href="https://www.reddit.com/r/pathofexile/comments/1eudwiv/loot_from_100_of_each_delve_boss/" target="_blank" rel="noopener">this Reddit study</a>,
      cited on poewiki.net &mdash; edit any rate if you have better data.
    </p>
  </main>

  <script src="ev.js"></script>
</body>
</html>
```

- [ ] **Step 4: Commit**

```bash
git add ev.html index.html track.html
git commit -m "Add Delve Boss EV Calculator page structure and nav links"
```

(No automated test for this task — static markup. Task 3 exercises it.)

---

### Task 3: DOM wiring (append to `ev.js`)

**Files:**
- Modify: `ev.js` (append below the Task 1 `module.exports` block)

**Interfaces:**
- Consumes: `BOSSES`, `getBossById`, `chaosValue`, `itemEV`, `bossTotalEV` (all available as globals in-browser since `ev.js` is loaded as a classic script), and the DOM ids from Task 2.
- Produces: no exports — entry point wiring the page.

- [ ] **Step 1: Append DOM wiring to `ev.js`**

```js
(function () {
  if (typeof document === 'undefined') return; // Node test environment - skip DOM wiring

  function formatChaos(n) {
    return (Math.round(n * 100) / 100).toLocaleString('en-US') + ' c';
  }

  function renderBoss(bossId) {
    var boss = getBossById(bossId);
    var tbody = document.getElementById('itemsTableBody');
    tbody.innerHTML = '';

    for (var i = 0; i < boss.items.length; i++) {
      var item = boss.items[i];
      var row = document.createElement('tr');

      var nameTd = document.createElement('td');
      var suffix = item.rate === null ? ' *' : (item.preliminary ? ' †' : '');
      nameTd.textContent = item.name + suffix;
      row.appendChild(nameTd);

      var rateTd = document.createElement('td');
      var rateInput = document.createElement('input');
      rateInput.type = 'number';
      rateInput.min = '0';
      rateInput.max = '100';
      rateInput.step = '0.1';
      rateInput.className = 'rate-input';
      rateInput.value = item.rate === null ? '' : String(item.rate);
      rateTd.appendChild(rateInput);
      row.appendChild(rateTd);

      var priceTd = document.createElement('td');
      var priceInput = document.createElement('input');
      priceInput.type = 'number';
      priceInput.min = '0';
      priceInput.step = '0.01';
      priceInput.className = 'price-input';
      priceInput.placeholder = '0';
      priceTd.appendChild(priceInput);
      row.appendChild(priceTd);

      var currencyTd = document.createElement('td');
      var currencySelect = document.createElement('select');
      currencySelect.className = 'currency-select';
      var chaosOpt = document.createElement('option');
      chaosOpt.value = 'chaos';
      chaosOpt.textContent = 'chaos';
      var divineOpt = document.createElement('option');
      divineOpt.value = 'divine';
      divineOpt.textContent = 'divine';
      currencySelect.appendChild(chaosOpt);
      currencySelect.appendChild(divineOpt);
      currencyTd.appendChild(currencySelect);
      row.appendChild(currencyTd);

      var evTd = document.createElement('td');
      evTd.className = 'ev-cell';
      evTd.textContent = '0 c';
      row.appendChild(evTd);

      tbody.appendChild(row);
    }

    recompute();
  }

  function recompute() {
    var divineRate = document.getElementById('divineRate').value;
    var tbody = document.getElementById('itemsTableBody');
    var rows = tbody.querySelectorAll('tr');
    var evs = [];

    rows.forEach(function (row) {
      var rateInput = row.querySelector('.rate-input');
      var priceInput = row.querySelector('.price-input');
      var currencySelect = row.querySelector('.currency-select');
      var evCell = row.querySelector('.ev-cell');

      var chaosPrice = chaosValue(priceInput.value, currencySelect.value, divineRate);
      var ev = itemEV(rateInput.value, chaosPrice);
      evs.push(ev);
      evCell.textContent = formatChaos(ev);
    });

    var totalPerRun = bossTotalEV(evs);
    document.getElementById('totalEvPerRun').textContent = formatChaos(totalPerRun);

    var runCount = parseFloat(document.getElementById('runCount').value);
    if (isNaN(runCount) || runCount < 0) runCount = 0;
    document.getElementById('totalEvForRuns').textContent = formatChaos(totalPerRun * runCount);
  }

  document.addEventListener('DOMContentLoaded', function () {
    var bossSelect = document.getElementById('bossSelect');
    BOSSES.forEach(function (boss) {
      var opt = document.createElement('option');
      opt.value = boss.id;
      opt.textContent = boss.name;
      bossSelect.appendChild(opt);
    });

    bossSelect.addEventListener('change', function () {
      renderBoss(bossSelect.value);
    });

    document.getElementById('divineRate').addEventListener('input', recompute);
    document.getElementById('runCount').addEventListener('input', recompute);
    document.getElementById('itemsTableBody').addEventListener('input', recompute);
    document.getElementById('itemsTableBody').addEventListener('change', recompute);

    renderBoss(BOSSES[0].id);
  });

  window.evDebug = { renderBoss: renderBoss, recompute: recompute }; // exposed for manual console verification
})();
```

- [ ] **Step 2: Syntax-check**

Run: `node --check ev.js`
Expected: no output, exit code 0

- [ ] **Step 3: Run the full test suite (regression check)**

Run: `node tests/data.test.js && node tests/calc.test.js && node tests/track.test.js && node tests/ev.test.js`
Expected: all four print their "all assertions passed" line

- [ ] **Step 4: Manual browser verification**

Serve the folder locally and open `ev.html`:
1. Default boss (Aul) shows 7 rows including "Desecrated Virtue *" with a blank rate field and "Zorath..." is not present for Aul (sanity check the row set matches the selected boss).
2. Switch boss to Kurgal → table re-renders with 9 rows, including "Zorath's Eye of the Inevitable †" and both socket-variant rows for Hale Negator/Command of the Pit.
3. Enter a chaos price on one row → its EV cell and the total both update live.
4. Enter a price with the currency dropdown set to "divine" while the exchange rate field is blank → that row's EV is 0 (not blank/NaN), confirming the graceful-degradation behavior.
5. Fill in the exchange rate (e.g. 150) → the same divine-priced row's EV updates correctly (price × rate × drop rate).
6. Change "Number of runs" → "Total EV for that many runs" scales accordingly.
7. Confirm nav links on all three pages (`index.html`, `track.html`, `ev.html`) correctly link to each other and highlight the active page.
8. Confirm no console errors on any of the three pages.

- [ ] **Step 5: Commit**

```bash
git add ev.js
git commit -m "Wire up Delve Boss EV Calculator DOM: boss switch, live EV, currency conversion"
```

---

## Self-Review Notes

- Spec coverage: boss/item data table (Task 1), UI shape incl. exchange rate/currency toggle/result (Task 2), live calculation and graceful blank/invalid-input handling (Tasks 1 and 3), nav updates across all pages (Task 2), source/version/sample-size disclosure (Task 2's footer), rollout constraint restated in Global Constraints.
- No placeholders: every step has literal code.
- Type/signature consistency checked: `chaosValue`/`itemEV`/`bossTotalEV` signatures match between Task 1's definitions and Task 3's call sites; DOM ids match between Task 2's markup and Task 3's `getElementById`/class-based `querySelector` calls.
