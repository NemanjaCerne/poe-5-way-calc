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

(function () {
  if (typeof document === 'undefined') return; // Node test environment - skip DOM wiring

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
