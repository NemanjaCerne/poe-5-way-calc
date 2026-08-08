var DOMAIN_MONSTER_LEVEL = 80;

// Community-reported average: ~10,200 kills per run, ~8% of a level's XP
// gained per run, measured at level 98.
var COMMUNITY_AVERAGE_REF_LEVEL = 98;
var COMMUNITY_AVERAGE_PERCENT = 8;

function safeZone(level) {
  return Math.floor(3 + level / 16);
}

function effectiveDifference(level, monsterLevel) {
  return Math.max(Math.abs(level - monsterLevel) - safeZone(level), 0);
}

function penaltyMultiplier(level, monsterLevel) {
  var diff = effectiveDifference(level, monsterLevel);
  var raw = Math.pow((level + 5) / (level + 5 + Math.pow(diff, 2.5)), 1.5);
  return Math.max(raw, 0.01);
}

function xpToNextLevel(level, xpTable) {
  if (level >= 100) return 0;
  return xpTable[level + 1] - xpTable[level];
}

function levelFromTotalXp(totalXp, xpTable) {
  var level = 1;
  for (var l = 1; l <= 100; l++) {
    if (xpTable[l] <= totalXp) {
      level = l;
    } else {
      break;
    }
  }
  return level;
}

function xpPerRunAt(level, refLevel, xpPerRunAtRef, monsterLevel) {
  var refMult = penaltyMultiplier(refLevel, monsterLevel);
  var mult = penaltyMultiplier(level, monsterLevel);
  return xpPerRunAtRef * (mult / refMult);
}

function xpPerRunFromPercent(percent, level, xpTable) {
  return (percent / 100) * xpToNextLevel(level, xpTable);
}

function communityAverageXpPerRun(xpTable) {
  return xpPerRunFromPercent(COMMUNITY_AVERAGE_PERCENT, COMMUNITY_AVERAGE_REF_LEVEL, xpTable);
}

function simulateRuns(opts) {
  var startLevel = opts.startLevel;
  var startXpIntoLevel = opts.startXpIntoLevel || 0;
  var targetLevel = opts.targetLevel;
  var targetXpIntoLevel = opts.targetXpIntoLevel || 0;
  var refLevel = opts.refLevel;
  var xpPerRunAtRef = opts.xpPerRunAtRef;
  var xpTable = opts.xpTable;
  var monsterLevel = opts.monsterLevel || DOMAIN_MONSTER_LEVEL;

  var startTotalXp = xpTable[startLevel] + startXpIntoLevel;
  var targetTotalXp = xpTable[targetLevel] + targetXpIntoLevel;

  if (targetTotalXp <= startTotalXp) {
    return { runs: 0, xpGap: 0, error: 'target is at or before start' };
  }

  var currentTotalXp = startTotalXp;
  var runs = 0;
  var maxRuns = 1000000;

  while (currentTotalXp < targetTotalXp && runs < maxRuns) {
    var currentLevel = levelFromTotalXp(currentTotalXp, xpTable);
    var perRun = xpPerRunAt(currentLevel, refLevel, xpPerRunAtRef, monsterLevel);
    currentTotalXp += perRun;
    runs += 1;
  }

  return { runs: runs, xpGap: targetTotalXp - startTotalXp };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DOMAIN_MONSTER_LEVEL: DOMAIN_MONSTER_LEVEL,
    COMMUNITY_AVERAGE_REF_LEVEL: COMMUNITY_AVERAGE_REF_LEVEL,
    COMMUNITY_AVERAGE_PERCENT: COMMUNITY_AVERAGE_PERCENT,
    safeZone: safeZone,
    penaltyMultiplier: penaltyMultiplier,
    xpToNextLevel: xpToNextLevel,
    levelFromTotalXp: levelFromTotalXp,
    xpPerRunAt: xpPerRunAt,
    xpPerRunFromPercent: xpPerRunFromPercent,
    communityAverageXpPerRun: communityAverageXpPerRun,
    simulateRuns: simulateRuns,
  };
}
