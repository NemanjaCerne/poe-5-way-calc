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
