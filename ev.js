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
