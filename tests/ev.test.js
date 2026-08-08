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
