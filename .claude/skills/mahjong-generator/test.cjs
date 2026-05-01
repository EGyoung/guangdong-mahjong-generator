// 自检：验证 analyzer 的胡牌判定与 accept 计算
const { isWinningHand, acceptingTiles, analyzeDiscards } = require('./analyzer.cjs');

function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exit(1); }
  console.log('  ok:', msg);
}

// 1. 标准胡：123m 456m 789m 123p 11s
console.log('Test 1: standard win, no ghost');
{
  const hand = ['1m','2m','3m','4m','5m','6m','7m','8m','9m','1p','2p','3p','1s','1s'];
  assert(isWinningHand(hand, '5z'), '123m456m789m123p11s 应胡');
}

// 2. 鬼牌补刻：111m 234p 567s 999s + 11z + 鬼(当将)
console.log('Test 2: ghost as pair half');
{
  const hand = ['1m','1m','1m','2p','3p','4p','5s','6s','7s','9s','9s','9s','1z','3z'];
  // 13 张 + 鬼3z=14；将是 1z+鬼？ 1z 只有1张，鬼当对将
  assert(isWinningHand(hand, '3z'), '111m+234p+567s+999s+(1z+鬼) 应胡');
}

// 3. 13 张听牌：缺 1m 即胡
console.log('Test 3: tenpai accept');
{
  const hand13 = ['2m','3m','4m','5m','6m','7m','8m','9m','1p','2p','3p','1s','1s'];
  const acc = acceptingTiles(hand13, '5z');
  // 万子 23456789，需补成 234+567+89? 89? 8m+9m 缺 7m？ 完整
  // 234m + 567m + 89?m + 123p + 11s — 89m 等 7m;
  // 也可拆成：234m+ 678m + 56m+? ...
  // 我们只需要 acc 非空、且包含真实进张，比如 7m
  console.log('  accept:', acc.join(','));
  assert(acc.length > 0, '应该有进张');
}

// 4. 鬼牌作万能：123m 456m 789m 12p + 鬼(当3p) 11s
console.log('Test 4: ghost as kanchan');
{
  const hand = ['1m','2m','3m','4m','5m','6m','7m','8m','9m','1p','2p','1s','1s','9z'];
  assert(isWinningHand(hand, '9z'), '鬼当 3p：应胡');
}

// 5. 不能胡的随机 13+1
console.log('Test 5: not win');
{
  const hand = ['1m','3m','5m','7m','9m','1p','3p','5p','7p','9p','1s','3s','5s','9z'];
  assert(!isWinningHand(hand, '7z'), '间张散牌不应胡');
}

// 6. analyzeDiscards 不返回会导致已胡的状态
console.log('Test 6: analyzeDiscards basic');
{
  // 取一个一向听手牌
  const hand = ['1m','2m','3m','4m','5m','6m','7m','8m','9m','1p','2p','3p','1s','3s'];
  // 鬼牌固定 5z 不在手内 → 但要求生成器手中必有鬼，这里仅测 API
  // 把 1s 换成鬼
  // 真正一向听：123m+456m+789m+12p+3s+5s+鬼，鬼无论怎样不胡
  const hand2 = ['1m','2m','3m','4m','5m','6m','7m','8m','9m','1p','2p','3s','5s','5z'];
  const r = analyzeDiscards(hand2, '5z');
  const keys = Object.keys(r).filter(k=>k!=='ALREADY_WIN');
  console.log('  discards:', keys, '(count =', keys.length, ')');
  assert(!r.ALREADY_WIN, '不应该已胡');
  assert(keys.length >= 1, '至少有一个有效切牌');
}

console.log('\nAll tests passed.');
