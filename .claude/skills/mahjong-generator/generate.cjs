// 麻将题目自动生成器
// 用法：node generate.js [count] [difficulty]
//   count: 生成题数，默认 10
//   difficulty: easy | medium | hard | mixed（默认 mixed，会按 4:4:2 比例生成）
//
// 输出 JSON 题目数组到 stdout，可重定向到 questions-generated.js
// 难度定义：
//   easy   — 一面孤张明显，最优解 prob >= 0.6，候选 >= 2，差距 >= 0.15
//   medium — 候选 >= 3，最优 prob 在 0.35-0.7，差距 0.05-0.2
//   hard   — 候选 >= 3，最优 prob <= 0.5，差距 <= 0.1（细微取舍）

const {
  ALL_TILES,
  idxToCode,
  isWinningHand,
  analyzeDiscards,
} = require('./analyzer.cjs');

// ===== 中文牌名 =====
const SUIT_CN = { m: '万', p: '筒', s: '条' };
const Z_CN = ['东', '南', '西', '北', '中', '发', '白'];
function codeCN(c) {
  const n = c[0], s = c[1];
  if (s === 'z') return Z_CN[parseInt(n, 10) - 1];
  return n + SUIT_CN[s];
}
function tilesCN(codes) { return codes.map(codeCN).join('、'); }

// ===== 随机工具 =====
function randInt(n) { return Math.floor(Math.random() * n); }
function pick(arr) { return arr[randInt(arr.length)]; }
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ===== 牌山：每种 4 张 =====
function newWall() {
  const wall = [];
  for (const c of ALL_TILES) for (let k = 0; k < 4; k++) wall.push(c);
  return shuffle(wall);
}

function codeToIdxLite(c) {
  const n = parseInt(c[0], 10);
  const s = c[1];
  if (s === 'm') return n - 1;
  if (s === 'p') return 9 + n - 1;
  if (s === 's') return 18 + n - 1;
  return 27 + n - 1;
}

function makeMeld() {
  const r = Math.random();
  if (r < 0.7) {
    const suit = pick(['m', 'p', 's']);
    const start = 1 + randInt(7);
    return [start + suit, (start + 1) + suit, (start + 2) + suit];
  } else {
    const t = pick(ALL_TILES);
    return [t, t, t];
  }
}

function makePair() {
  const t = pick(ALL_TILES);
  return [t, t];
}

// 构造一手"近胡"牌：4 面子 + 1 将，再扰动 1-2 张（一定包含 1 张鬼）
function buildNearWinHand(wildcard) {
  const counts = new Array(34).fill(0);
  const tiles = [];
  for (let m = 0; m < 4; m++) {
    let placed = false;
    for (let retry = 0; retry < 30 && !placed; retry++) {
      const meld = makeMeld();
      if (meld.every(c => counts[codeToIdxLite(c)] < 4)) {
        meld.forEach(c => { counts[codeToIdxLite(c)]++; tiles.push(c); });
        placed = true;
      }
    }
    if (!placed) return null;
  }
  let pairPlaced = false;
  for (let retry = 0; retry < 30 && !pairPlaced; retry++) {
    const pair = makePair();
    if (counts[codeToIdxLite(pair[0])] + 2 <= 4) {
      pair.forEach(c => { counts[codeToIdxLite(c)]++; tiles.push(c); });
      pairPlaced = true;
    }
  }
  if (tiles.length !== 14) return null;

  // 替换 1 张为鬼牌
  const ghostPos = randInt(14);
  const replaced = tiles[ghostPos];
  // 从计数中扣除被替换的牌
  counts[codeToIdxLite(replaced)]--;
  tiles[ghostPos] = wildcard;
  // 鬼牌不计入 counts（counts 只记真牌）

  // 再替换 1 张为随机不同牌
  if (Math.random() < 0.9) {
    let pos;
    let attempts = 0;
    do {
      pos = randInt(14);
      attempts++;
    } while ((pos === ghostPos || tiles[pos] === wildcard) && attempts < 20);
    if (pos !== ghostPos && tiles[pos] !== wildcard) {
      const old = tiles[pos];
      counts[codeToIdxLite(old)]--;
      let nt;
      let tries = 0;
      do {
        nt = pick(ALL_TILES);
        tries++;
      } while ((nt === old || counts[codeToIdxLite(nt)] >= 4) && tries < 50);
      counts[codeToIdxLite(nt)]++;
      tiles[pos] = nt;
    }
  }

  // 校验
  for (const v of counts) if (v > 4) return null;
  if (!tiles.includes(wildcard)) return null;
  return sortHand(tiles, wildcard);
}

function suitOrder(c) {
  const map = { m: 0, p: 1, s: 2, z: 3 };
  return map[c[1]] * 10 + parseInt(c[0], 10);
}
function sortHand(hand, wildcard) {
  // 鬼牌排最后
  const others = hand.filter(c => c !== wildcard).sort((a, b) => suitOrder(a) - suitOrder(b));
  const ghosts = hand.filter(c => c === wildcard);
  return [...others, ...ghosts];
}

// ===== 难度判定 =====
function classify(analysis) {
  const entries = Object.entries(analysis).filter(([k]) => k !== 'ALREADY_WIN');
  if (entries.length < 2) return null;
  const probs = entries.map(([, v]) => v.prob).sort((a, b) => b - a);
  const best = probs[0];
  const second = probs[1];
  const gap = best - second;
  const candidates = entries.length;

  // 概率为「进张数 / 牌山剩余张数」，实际值通常 0.05-0.30
  if (best >= 0.15 && gap >= 0.04) return 'easy';
  if (candidates >= 3 && best >= 0.10 && gap >= 0.015 && gap <= 0.05) return 'medium';
  if (candidates >= 3 && gap > 0 && gap < 0.02) return 'hard';
  return null;
}

// ===== 评语生成（中文，避免 m/p/s/z） =====
function commentFor(discard, data, allAnalysis, wildcard) {
  const probs = Object.values(allAnalysis).map(v => v.prob);
  const best = Math.max(...probs);
  const isBest = data.prob >= best - 1e-9;
  const acceptCN = data.accept.map(codeCN).join('、');
  const pct = Math.round(data.prob * 100);
  const ghostCN = codeCN(wildcard);

  if (isBest) {
    return `打${codeCN(discard)}最优。听 ${acceptCN}（共 ${data.accept.length} 种），进张面 ${pct}%。鬼牌（${ghostCN}）保留可灵活补搭。`;
  }
  const gap = Math.round((best - data.prob) * 100);
  if (gap <= 8) {
    return `打${codeCN(discard)}次优，听 ${acceptCN}，进张 ${pct}%，比最优解仅少约 ${gap}%。可以接受但稍欠广度。`;
  }
  return `打${codeCN(discard)}进张面收窄，仅 ${acceptCN}（${pct}%）。比最优解少约 ${gap}%，不推荐。`;
}

// ===== 题面 desc 生成 =====
function descFor(hand, wildcard, analysis) {
  const ghostCN = codeCN(wildcard);
  const entries = Object.entries(analysis).sort((a, b) => b[1].prob - a[1].prob);
  const bestDiscard = entries[0][0];
  const bestData = entries[0][1];
  const bestCN = codeCN(bestDiscard);

  // 描述模板
  const candCount = entries.length;
  const acceptN = bestData.accept.length;
  const templates = [
    `本局鬼牌为${ghostCN}。手中有 ${candCount} 个候选切牌，最广进张面达 ${acceptN} 种。要在效率与安全间做出选择。`,
    `鬼牌：${ghostCN}。复合形手牌，${candCount} 处可切，进张面差距细微，请细算后再下手。`,
    `鬼牌（${ghostCN}）已在手中。表面看似多种切法，实际广度差距明显，找出真正最优的一张。`,
    `${ghostCN}为鬼。手牌处于一向听，关键在于辨认出能让进张面最大化的那张废牌。`,
    `本题鬼牌：${ghostCN}。多搭复合，${candCount} 个候选打牌都能听牌，但其中只有一张能听到 ${acceptN} 种进张。`,
  ];
  return pick(templates);
}

// ===== 单题生成 =====
function tryGenerateOne(targetDifficulty, maxTries = 4000) {
  for (let t = 0; t < maxTries; t++) {
    const wildcard = pick(ALL_TILES);
    const hand = buildNearWinHand(wildcard);
    if (!hand) continue;

    if (isWinningHand(hand, wildcard)) continue;

    const analysis = analyzeDiscards(hand, wildcard);
    if (analysis.ALREADY_WIN) continue;
    const candidates = Object.keys(analysis);
    if (candidates.length < 2) continue;

    const diff = classify(analysis);
    if (targetDifficulty !== 'mixed' && diff !== targetDifficulty) continue;
    if (targetDifficulty === 'mixed' && diff === null) continue;

    const finalDiff = targetDifficulty === 'mixed' ? diff : targetDifficulty;
    return buildPuzzle(hand, wildcard, analysis, finalDiff);
  }
  return null;
}

let __id = 0;
function buildPuzzle(hand, wildcard, analysis, difficulty) {
  __id += 1;
  const id = `${difficulty}-gen-${__id}`;
  const desc = descFor(hand, wildcard, analysis);
  const sortedEntries = Object.entries(analysis).sort((a, b) => b[1].prob - a[1].prob);

  const out = {};
  for (const [discard, data] of sortedEntries) {
    out[discard] = {
      accept: data.accept,
      prob: Math.round(data.prob * 100) / 100,
      comment: commentFor(discard, data, analysis, wildcard),
    };
  }
  out.DEFAULT = { accept: ['无'], prob: 0 };

  return { id, desc, wildcard, hand, analysis: out, difficulty };
}

// ===== 主程序 =====
function main() {
  const args = process.argv.slice(2);
  const count = parseInt(args[0] || '10', 10);
  const difficulty = args[1] || 'mixed';

  const result = { easy: [], medium: [], hard: [] };
  let made = 0;
  let attempts = 0;
  const maxAttempts = count * 8;

  while (made < count && attempts < maxAttempts) {
    attempts += 1;
    let target = difficulty;
    if (difficulty === 'mixed') {
      const r = made / count;
      if (r < 0.4) target = 'easy';
      else if (r < 0.8) target = 'medium';
      else target = 'hard';
    }
    const p = tryGenerateOne(target);
    if (!p) continue;
    result[p.difficulty].push(p);
    made += 1;
  }

  // 重新编号
  ['easy', 'medium', 'hard'].forEach(level => {
    result[level].forEach((p, i) => {
      p.id = `${level}-${i + 1}`;
      delete p.difficulty;
    });
  });

  const outFile = `// 自动生成的麻将题库（${new Date().toISOString()}）
// 共 ${made} 题（easy ${result.easy.length} / medium ${result.medium.length} / hard ${result.hard.length}）
window.MAHJONG_QUESTIONS = ${JSON.stringify(result, null, 2)};
`;
  process.stdout.write(outFile);
  process.stderr.write(`生成完成：${made}/${count} 题（尝试 ${attempts} 次）\n`);
  process.stderr.write(`  简单：${result.easy.length}  中等：${result.medium.length}  困难：${result.hard.length}\n`);
}

if (require.main === module) main();

module.exports = { tryGenerateOne, buildPuzzle, buildNearWinHand };
