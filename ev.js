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
