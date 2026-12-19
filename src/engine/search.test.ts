import { describe, expect, it } from 'vitest';
import { createInitialBoard } from './constants';
import { applySingleMove, generateLegalTurnSequences, serializeBoardState } from './rules';
import { applySequence } from './turnUtils';
import { mulberry32 } from './random';
import { searchBestSequence, turnOutcomes } from './search';
import { BoardState, Player } from './types';

const emptyBoard = (): BoardState => ({
  points: Array.from({ length: 24 }, () => ({ owner: null as Player | null, count: 0 })),
  bar: { WHITE: 0, BLACK: 0 },
  borneOff: { WHITE: 0, BLACK: 0 },
  lockedHomeHitPoints: [],
});

describe('search engine', () => {
  it('applySequence matches chained applySingleMove on random turns', () => {
    for (const forbid of [false, true]) {
      const rng = mulberry32(99);
      let board = createInitialBoard();
      let player: 'WHITE' | 'BLACK' = 'WHITE';
      for (let turn = 0; turn < 15; turn++) {
        const d1 = Math.floor(rng() * 6) + 1;
        const d2 = Math.floor(rng() * 6) + 1;
        const dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
        const seqs = generateLegalTurnSequences(board, player, dice, forbid);
        for (const seq of seqs.slice(0, 8)) {
          let chained = board;
          for (const m of seq.moves) chained = applySingleMove(chained, player, m, forbid);
          const fast = applySequence(board, player, seq.moves, forbid);
          expect(serializeBoardState(fast)).toBe(serializeBoardState(chained));
        }
        if (seqs.length > 0) {
          let next = applySequence(board, player, seqs[0].moves, forbid);
          next = { ...next, lockedHomeHitPoints: [] };
          board = next;
        }
        player = player === 'WHITE' ? 'BLACK' : 'WHITE';
      }
    }
  });

  it('turnOutcomes collapses permutations', () => {
    const board = createInitialBoard();
    const outcomes = turnOutcomes(board, 'WHITE', [1, 1], false);
    expect(outcomes.length).toBeGreaterThan(0);
    expect(new Set(outcomes.map((o) => o.key)).size).toBe(outcomes.length);
  });

  it('turnOutcomes respects forbidHitAndHideInHome', () => {
    const b = emptyBoard();
    b.points[9] = { owner: 'WHITE', count: 1 };
    b.borneOff.WHITE = 14;
    b.points[4] = { owner: 'BLACK', count: 1 };
    b.borneOff.BLACK = 14;
    const allowed = turnOutcomes(b, 'WHITE', [5, 1], false);
    const locked = turnOutcomes(b, 'WHITE', [5, 1], true);
    expect(
      allowed.some(
        (o) =>
          o.seq.moves.length === 2 &&
          o.seq.moves[0].isHomeBoardHit &&
          o.seq.moves[0].to === 4 &&
          o.seq.moves[1].to === 3
      )
    ).toBe(true);
    expect(locked.some((o) => o.seq.moves.some((m) => m.isHomeBoardHit))).toBe(true);
    expect(
      locked.some((o) => o.seq.moves.some((_m, idx) => idx > 0 && o.seq.moves[idx - 1].isHomeBoardHit))
    ).toBe(false);
    expect(locked.some((o) => o.seq.moves.length === 2)).toBe(true);
  });

  it('searchBestSequence returns null on empty input and is deterministic', () => {
    const board = createInitialBoard();
    expect(searchBestSequence(board, 'WHITE', [], { depth: 1, evaluator: () => 0 })).toBeNull();
    const seqs = generateLegalTurnSequences(board, 'WHITE', [3, 1], false);
    const zero = () => 0;
    const r1 = searchBestSequence(board, 'WHITE', seqs, { depth: 1, evaluator: zero })!;
    const r2 = searchBestSequence(board, 'WHITE', seqs, { depth: 1, evaluator: zero })!;
    expect(r1.seq).toEqual(r2.seq);
    expect(r1.depthCompleted).toBe(1);
  });

  it('picks the opening 5-point (3-1) for both colours with a home-point evaluator', () => {
    const homePointEval = (board: BoardState, player: Player): number => {
      const mine = player === 'WHITE' ? 4 : 19;
      const theirs = player === 'WHITE' ? 19 : 4;
      const own = board.points[mine];
      const opp = board.points[theirs];
      return (own.owner === player && own.count >= 2 ? 1 : 0) - (opp.owner !== player && opp.count >= 2 ? 1 : 0);
    };
    for (const player of ['WHITE', 'BLACK'] as Player[]) {
      const board = createInitialBoard();
      const seqs = generateLegalTurnSequences(board, player, [3, 1], false);
      const res = searchBestSequence(board, player, seqs, { depth: 0, evaluator: homePointEval })!;
      const targets = res.seq.moves.map((m) => m.to);
      const fivePoint = player === 'WHITE' ? 4 : 19;
      expect(targets).toContain(fivePoint);
    }
  });

  it('prefers the immediate winning move even when the evaluator dislikes the position', () => {
    const b = emptyBoard();
    b.points[2] = { owner: 'WHITE', count: 1 };
    b.borneOff.WHITE = 14;
    b.points[23] = { owner: 'BLACK', count: 1 };
    b.borneOff.BLACK = 14;
    const seqs = generateLegalTurnSequences(b, 'WHITE', [2, 2], false);
    const res = searchBestSequence(b, 'WHITE', seqs, { depth: 1, evaluator: () => -100 })!;
    expect(res.seq.moves.some((m) => m.to === 'OFF')).toBe(true);
    expect(res.score).toBeGreaterThanOrEqual(1);
  });
});
