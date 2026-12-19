import { describe, expect, it } from 'vitest';
import { runMatch } from './benchmark';
import type { Strategy } from './benchmark';
import { chooseBestMoveSequence as legacyChoose } from './legacyAi';
import { chooseBestMoveSequence } from './ai';
import { searchBestSequence } from './search';
import { makeEngineEvaluator } from './evaluate';
import { NN_WEIGHTS } from './nnWeights';
import type { AIDifficulty } from './types';

declare const process: { env: Record<string, string | undefined> };

const GAMES = Number(process.env.BENCH_GAMES || 40);

const legacyStrategy = (difficulty: AIDifficulty): Strategy => (board, player, _dice, seqs) =>
  legacyChoose(board, player, seqs, difficulty);

const newEngineStrategy = (difficulty: AIDifficulty): Strategy => (board, player, _dice, seqs) =>
  chooseBestMoveSequence(board, player, seqs, difficulty);

const nnOnePlyStrategy: Strategy = (board, player, _dice, seqs) =>
  searchBestSequence(board, player, seqs, {
    depth: 0,
    evaluator: makeEngineEvaluator(NN_WEIGHTS),
    forbidHitAndHideInHome: false,
  })!.seq;

describe.skipIf(!process.env.RUN_BENCH)('AI strength benchmark (seeded)', () => {
  it('new GRANDMASTER beats legacy GRANDMASTER', () => {
    const r = runMatch(newEngineStrategy('GRANDMASTER'), legacyStrategy('GRANDMASTER'), GAMES, 50000);
    console.log(`newGM vs legacyGM: ${r.aWins}/${r.games} = ${(r.rate * 100).toFixed(1)}%`);
    expect(r.rate).toBeGreaterThanOrEqual(0.65);
  }, 1200000);

  it('new SKILLED beats legacy SKILLED and legacy GRANDMASTER', () => {
    const r = runMatch(newEngineStrategy('SKILLED'), legacyStrategy('SKILLED'), GAMES, 52000);
    console.log(`newSKILLED vs legacySKILLED: ${r.aWins}/${r.games} = ${(r.rate * 100).toFixed(1)}%`);
    expect(r.rate).toBeGreaterThanOrEqual(0.6);
    const r2 = runMatch(newEngineStrategy('SKILLED'), legacyStrategy('GRANDMASTER'), GAMES, 52000);
    console.log(`newSKILLED vs legacyGM: ${r2.aWins}/${r2.games} = ${(r2.rate * 100).toFixed(1)}%`);
    expect(r2.rate).toBeGreaterThanOrEqual(0.55);
  }, 1200000);

  it('new GRANDMASTER beats NN 1-ply', () => {
    const r = runMatch(newEngineStrategy('GRANDMASTER'), nnOnePlyStrategy, GAMES, 54000);
    console.log(`newGM vs nn1ply: ${r.aWins}/${r.games} = ${(r.rate * 100).toFixed(1)}%`);
    expect(r.rate).toBeGreaterThanOrEqual(0.55);
  }, 1200000);
});
