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
      refRow.classList.toggle('hidden', v === 'average');
      xpRow.classList.toggle('hidden', v !== 'xpAmount');
      pctRow.classList.toggle('hidden', v !== 'percent');
      recompute();
    }

    sourceEl.addEventListener('change', update);
    update();
  }

  // A run you personally tracked can't have been measured at a level above
  // your current Start level - you haven't been there yet. Clamp to match,
  // and only rewrite the field while it isn't the one being actively typed in.
  function enforceRefLevelBound(startLevel) {
    var input = document.getElementById('advancedRefLevel');
    input.max = startLevel;
    var clamped = Math.min(clampLevel(input.value), startLevel);
    if (document.activeElement !== input && String(clamped) !== input.value) {
      input.value = clamped;
    }
    return clamped;
  }

  function resolveReference(startLevel) {
    var source = document.getElementById('advancedSource').value;
    var refLevel = enforceRefLevelBound(startLevel);

    if (source === 'xpAmount') {
      var xpAmount = numberOr(document.getElementById('advancedXpAmount').value, 0);
      return { refLevel: refLevel, xpPerRunAtRef: xpAmount };
    }

    if (source === 'percent') {
      var pct = numberOr(document.getElementById('advancedPercent').value, 0);
      return { refLevel: refLevel, xpPerRunAtRef: xpPerRunFromPercent(pct, refLevel, XP_TABLE) };
    }

    return { refLevel: COMMUNITY_AVERAGE_REF_LEVEL, xpPerRunAtRef: communityAverageXpPerRun(XP_TABLE) };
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

    var ref = resolveReference(startLevel);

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
