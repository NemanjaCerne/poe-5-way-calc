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
