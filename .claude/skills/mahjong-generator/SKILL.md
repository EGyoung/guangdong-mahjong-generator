---
name: mahjong-generator
description: Generate mahjong "what to discard" puzzles for the AIProject practice app (public/questions.js). Use this skill when the user asks to generate, create, add, or refresh mahjong puzzles / questions / 题目 / 题库 for this project. Produces algorithmically verified puzzles — the hand is guaranteed not-yet-won, all `accept` tiles are exhaustively computed, probabilities are exact, and `desc` / `comment` use Chinese tile names only (no `m`/`p`/`s`/`z` codes).
---

# 麻将题目生成器

This skill generates puzzles for `public/questions.js`. The original puzzles had several issues this skill fixes:

1. **`accept` lists were incomplete** — solved by exhaustive search over all 34 tiles.
2. **Hands were sometimes already winning** — solved by validating with `isWinningHand` and rejecting.
3. **`desc` / `comment` mixed in `m`/`p`/`s`/`z` codes** — solved by always rendering tiles via `codeCN()` (e.g. `5m` → `5万`, `3z` → `西`).

## Files

- `analyzer.cjs` — exact mahjong solver: `isWinningHand`, `acceptingTiles`, `analyzeDiscards` with full ghost (鬼牌) support.
- `generate.cjs` — puzzle generator: builds near-winning hands, classifies by difficulty, writes Chinese-only descriptions.
- `test.cjs` — sanity tests for the solver.

## Usage

From the project root:

```bash
# Generate 20 puzzles, mixed difficulty, write to public/questions.js
node .claude/skills/mahjong-generator/generate.cjs 20 mixed > public/questions.js

# Run only one difficulty
node .claude/skills/mahjong-generator/generate.cjs 10 easy > /tmp/easy.js

# Verify the analyzer
node .claude/skills/mahjong-generator/test.cjs
```

Arguments:
- `count` (default 10) — total puzzles to emit.
- `difficulty` ∈ `easy` | `medium` | `hard` | `mixed` (default `mixed`, biased ~4:4:2).

## How it stays correct

- Hand construction: builds 4 melds + 1 pair (a winning hand), then perturbs 1–2 tiles to break it into a 1-shanten / tenpai state. Always includes exactly 1 ghost tile.
- `isWinningHand(hand, wildcard)` is run before accepting any hand — already-won hands are rejected.
- `acceptingTiles(hand13, wildcard)` enumerates all 34 tiles and tests `canWin` for each, so `accept` is provably complete.
- `prob` = (remaining accepting tiles in wall) / (total remaining tiles), where wall starts at 4 of each minus what's visible in hand. This replaces the original file's hand-tuned numbers.
- Difficulty is classified from the realized `(best_prob, gap_to_second)` distribution, not pre-set.

## Conventions

- Tile codes internally: `1m..9m` 万, `1p..9p` 筒, `1s..9s` 条, `1z..7z` 东南西北中发白.
- All player-visible strings (`desc`, `comment`) use `codeCN()`. Never write `m`/`p`/`s`/`z` to those fields. Add new sentence templates in `descFor()` / `commentFor()` if you need more variety.
- Discarding the ghost is disallowed (matches the existing UI rule).

## Extending

- To add new difficulty heuristics, edit `classify()` in `generate.cjs`. The realistic `prob` range is roughly 0.05–0.30 (real wall math, not the inflated 0.4–0.9 the legacy file used).
- To add 7-pairs (七对) or other yaku, extend `canWin()` in `analyzer.cjs` with an alternate decomposition path.
