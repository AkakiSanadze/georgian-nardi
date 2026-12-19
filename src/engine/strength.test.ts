import { describe, expect, it } from 'vitest';

declare const process: { env: Record<string, string | undefined> };
import { runMatch } from './benchmark';
import type { Strategy } from './benchmark';
import { chooseBestMoveSequence as legacyChoose } from './legacyAi';
import { searchBestSequence } from './search';
import { makeEngineEvaluator } from './evaluate';
import { NN_WEIGHTS } from './nnWeights';
import type { AIDifficulty } from './types';

const GAMES = Number(process.env.BENCH_GAMES || 100); // 100 games per matchup ≈ 2–6 min on this laptop

const legacyStrategy = (difficulty: AIDifficulty): Strategy => (board, player, _dice, seqs) =>
  legacyChoose(board, player, seqs, difficulty);

const nnOnePlyStrategy: Strategy = (board, player, _dice, seqs) =>
  searchBestSequence(board, player, seqs, {
    depth: 0,
    evaluator: makeEngineEvaluator(NN_WEIGHTS),
    forbidHitAndHideInHome: false,
  })!.seq;

const nnSearchStrategy: Strategy = (board, player, _dice, seqs) =>
  searchBestSequence(board, player, seqs, {
    depth: 1,
    rootBeam: 8, // smaller beam keeps a 100-game benchmark to a few minutes
    evaluator: makeEngineEvaluator(NN_WEIGHTS),
    forbidHitAndHideInHome: false,
  })!.seq;

describe.skipIf(!process.env.RUN_BENCH)('AI strength benchmark (seeded)', () => {
  it('NN 1-ply beats legacy GRANDMASTER', () => {
    const r = runMatch(nnOnePlyStrategy, legacyStrategy('GRANDMASTER'), GAMES, 50000);
    console.log(`nn1ply vs legacyGM: ${r.aWins}/${r.games} = ${(r.rate * 100).toFixed(1)}%`);
    expect(r.rate).toBeGreaterThanOrEqual(0.65);
  }, 900000);

  it('NN + 1-turn expectiminimax beats legacy GRANDMASTER', () => {
    const r = runMatch(nnSearchStrategy, legacyStrategy('GRANDMASTER'), GAMES, 50000);
    console.log(`nnSearch vs legacyGM: ${r.aWins}/${r.games} = ${(r.rate * 100).toFixed(1)}%`);
    expect(r.rate).toBeGreaterThanOrEqual(0.70);
  }, 900000);

  it('NN + search beats NN 1-ply', () => {
    const r = runMatch(nnSearchStrategy, nnOnePlyStrategy, GAMES, 52000);
    console.log(`nnSearch vs nn1ply: ${r.aWins}/${r.games} = ${(r.rate * 100).toFixed(1)}%`);
    expect(r.rate).toBeGreaterThanOrEqual(0.55);
  }, 900000);
});