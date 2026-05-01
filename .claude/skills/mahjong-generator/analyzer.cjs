// 麻将胡牌精确判定 + 进张分析（支持 1 张鬼牌）
// 牌索引：0-8 万(1m-9m) / 9-17 筒(1p-9p) / 18-26 条(1s-9s) / 27-33 字(1z-7z)

const SUITS = ['m', 'p', 's', 'z'];

function codeToIdx(code) {
  const n = parseInt(code[0], 10);
  const s = code[1];
  if (s === 'm') return n - 1;
  if (s === 'p') return 9 + n - 1;
  if (s === 's') return 18 + n - 1;
  if (s === 'z') return 27 + n - 1;
  throw new Error('bad code: ' + code);
}

function idxToCode(i) {
  if (i < 9) return (i + 1) + 'm';
  if (i < 18) return (i - 9 + 1) + 'p';
  if (i < 27) return (i - 18 + 1) + 's';
  return (i - 27 + 1) + 'z';
}

const ALL_TILES = Array.from({ length: 34 }, (_, i) => idxToCode(i));

function handToCounts(handCodes, wildcardCode) {
  // wildcardCode 出现一次时计为 joker；若出现多次，仅第一张做 joker
  const counts = new Array(34).fill(0);
  let wildcards = 0;
  let ghostUsed = false;
  for (const c of handCodes) {
    if (c === wildcardCode && !ghostUsed) {
      wildcards += 1;
      ghostUsed = true;
    } else {
      counts[codeToIdx(c)] += 1;
    }
  }
  return { counts, wildcards };
}

// 判定 counts (4*余) + wildcards 张鬼，能否拆出 meldsLeft 个面子
function canMelds(counts, wildcards, meldsLeft) {
  if (meldsLeft === 0) {
    if (wildcards !== 0) return false;
    for (let i = 0; i < 34; i++) if (counts[i] !== 0) return false;
    return true;
  }
  // 找第一个非 0 位置
  let i = 0;
  while (i < 34 && counts[i] === 0) i++;

  if (i === 34) {
    // 全是鬼，鬼必须正好凑成 3*meldsLeft
    return wildcards === meldsLeft * 3;
  }

  // 1) 刻子（含鬼补位）
  for (let useReal = Math.min(3, counts[i]); useReal >= 1; useReal--) {
    const needW = 3 - useReal;
    if (needW > wildcards) continue;
    counts[i] -= useReal;
    if (canMelds(counts, wildcards - needW, meldsLeft - 1)) {
      counts[i] += useReal;
      return true;
    }
    counts[i] += useReal;
  }

  // 2) 顺子（仅数牌、起点 1-7；含鬼补位）
  if (i < 27 && (i % 9) <= 6) {
    // 必须使用 i 的真牌做起点（因为 i 是首个非 0 位）
    const a = counts[i], b = counts[i + 1], c = counts[i + 2];
    if (a >= 1) {
      const useB = b >= 1 ? 1 : 0;
      const useC = c >= 1 ? 1 : 0;
      const needW = (1 - useB) + (1 - useC);
      if (needW <= wildcards) {
        counts[i] -= 1;
        counts[i + 1] -= useB;
        counts[i + 2] -= useC;
        if (canMelds(counts, wildcards - needW, meldsLeft - 1)) {
          counts[i] += 1;
          counts[i + 1] += useB;
          counts[i + 2] += useC;
          return true;
        }
        counts[i] += 1;
        counts[i + 1] += useB;
        counts[i + 2] += useC;
      }
    }
  }

  return false;
}

// 14 张能否胡（含鬼）
function canWin(counts, wildcards) {
  // 4 面子 + 1 将
  // a) 真牌做将
  for (let i = 0; i < 34; i++) {
    if (counts[i] >= 2) {
      counts[i] -= 2;
      if (canMelds(counts, wildcards, 4)) {
        counts[i] += 2;
        return true;
      }
      counts[i] += 2;
    }
  }
  // b) 将含鬼（1 真 + 1 鬼）
  if (wildcards >= 1) {
    for (let i = 0; i < 34; i++) {
      if (counts[i] >= 1) {
        counts[i] -= 1;
        if (canMelds(counts, wildcards - 1, 4)) {
          counts[i] += 1;
          return true;
        }
        counts[i] += 1;
      }
    }
  }
  // c) 将全鬼（2 鬼）
  if (wildcards >= 2) {
    if (canMelds(counts, wildcards - 2, 4)) return true;
  }
  return false;
}

function isWinningHand(handCodes, wildcardCode) {
  if (handCodes.length !== 14) return false;
  const { counts, wildcards } = handToCounts(handCodes, wildcardCode);
  return canWin(counts, wildcards);
}

// 输入 13 张（含鬼），返回所有能让其胡的进张牌列表
function acceptingTiles(hand13, wildcardCode) {
  if (hand13.length !== 13) throw new Error('need 13 tiles');
  const accept = [];
  const { counts: baseCounts, wildcards } = handToCounts(hand13, wildcardCode);
  for (let i = 0; i < 34; i++) {
    baseCounts[i] += 1;
    if (canWin(baseCounts, wildcards)) accept.push(idxToCode(i));
    baseCounts[i] -= 1;
  }
  return accept;
}

// 计算进张概率：剩余可摸数 / 牌山剩余
// 牌山：每种 4 张；扣除手牌中可见牌
function calcProb(hand13, wildcardCode, acceptList) {
  const visible = new Array(34).fill(0);
  for (const c of hand13) visible[codeToIdx(c)] += 1;
  let totalRemain = 0;
  for (let i = 0; i < 34; i++) totalRemain += (4 - visible[i]);
  let goodRemain = 0;
  for (const c of acceptList) {
    goodRemain += (4 - visible[codeToIdx(c)]);
  }
  if (totalRemain === 0) return 0;
  return goodRemain / totalRemain;
}

// 对 14 张手牌，分析每种「打出去」的候选
// 返回 { discardCode: { accept: [...], prob, remainCount } }
function analyzeDiscards(hand14, wildcardCode) {
  if (hand14.length !== 14) throw new Error('need 14 tiles');
  if (isWinningHand(hand14, wildcardCode)) {
    return { ALREADY_WIN: true };
  }
  const result = {};
  const seen = new Set();
  // 不允许打鬼牌（约定）
  let ghostSkipped = false;
  for (const code of hand14) {
    if (code === wildcardCode && !ghostSkipped) {
      ghostSkipped = true;
      continue;
    }
    if (seen.has(code)) continue;
    seen.add(code);
    const hand13 = [...hand14];
    hand13.splice(hand13.indexOf(code), 1);
    const accept = acceptingTiles(hand13, wildcardCode);
    if (accept.length === 0) continue;
    const prob = calcProb(hand13, wildcardCode, accept);
    result[code] = { accept, prob };
  }
  return result;
}

module.exports = {
  ALL_TILES,
  codeToIdx,
  idxToCode,
  isWinningHand,
  acceptingTiles,
  calcProb,
  analyzeDiscards,
};
