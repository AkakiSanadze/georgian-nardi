import { describe, expect, it } from 'vitest';
import { playSeededGame, Strategy } from './benchmark';
import { chooseBestMoveSequence } from './legacyAi';
import { AIDifficulty } from './types';

export const legacyStrategy = (difficulty: AIDifficulty): Strategy => (
  board,
  player,
  _dice,
  legalSequences
) => chooseBestMoveSequence(board, player, legalSequences, difficulty);

describe('benchmark harness', () => {
  it('is deterministic and legal for a fixed seed', () => {
    const s = legacyStrategy('SKILLED');
    const g1 = playSeededGame(s, s, 12345);
    const g2 = playSeededGame(s, s, 12345);
    expect(g1).toEqual(g2);
    expect(['WHITE', 'BLACK']).toContain(g1.winner);
    expect(g1.turns).toBeGreaterThan(5);
  });
});