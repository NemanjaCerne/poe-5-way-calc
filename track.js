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
