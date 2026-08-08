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
