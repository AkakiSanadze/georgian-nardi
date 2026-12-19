import { afterEach, describe, expect, it } from 'vitest';
import { createInitialBoard } from './constants';
import { requestAIMove, __setWorkerFactoryForTests, WorkerLike, AIResponse } from './aiClient';
import { chooseBestMoveSequence } from './ai';
import { generateLegalTurnSequences } from './rules';
import { BoardState, Player } from './types';

const emptyBoard = (): BoardState => ({
  points: Array.from({ length: 24 }, () => ({ owner: null as Player | null, count: 0 })),
  bar: { WHITE: 0, BLACK: 0 },
  borneOff: { WHITE: 0, BLACK: 0 },
  lockedHomeHitPoints: [],
});

afterEach(() => {
  __setWorkerFactoryForTests(null);
});

describe('aiClient', () => {
  it('falls back to synchronous move selection in Node', async () => {
    const board = createInitialBoard();
    const res = await requestAIMove({
      board,
      player: 'WHITE',
      dice: [3, 1],
      difficulty: 'SKILLED',
      options: { depth: 0 },
    });
    expect(res.noMoves).toBe(false);
    expect(res.sequence).not.toBeNull();
    const seqs = generateLegalTurnSequences(board, 'WHITE', [3, 1], false);
    const direct = chooseBestMoveSequence(board, 'WHITE', seqs, 'SKILLED', undefined, { depth: 0 });
    expect(res.sequence).toEqual(direct);
  });

  it('reports noMoves when no legal sequence exists', async () => {
    const b = emptyBoard();
    for (let i = 0; i <= 5; i++) b.points[i] = { owner: 'WHITE', count: 2 };
    b.points[12] = { owner: 'WHITE', count: 3 };
    b.bar.BLACK = 1;
    b.borneOff.BLACK = 14;
    const res = await requestAIMove({
      board: b,
      player: 'BLACK',
      dice: [1, 1],
      difficulty: 'SKILLED',
    });
    expect(res.noMoves).toBe(true);
    expect(res.sequence).toBeNull();
  });

  it('correlates worker responses by id and reuses one worker', async () => {
    const sentinel = { moves: [], diceUsed: [] };
    let factoryCalls = 0;
    let posted: { id: number; [k: string]: unknown }[] = [];
    const fake: WorkerLike = {
      onmessage: null,
      onerror: null,
      terminate() {},
      postMessage(msg: unknown) {
        const m = msg as { id: number };
        posted.push(m);
        const reply: AIResponse & { id: number } = {
          id: m.id,
          sequence: sentinel,
          noMoves: false,
          ms: 1,
        };
        fake.onmessage?.({ data: reply } as MessageEvent);
      },
    };
    __setWorkerFactoryForTests(() => {
      factoryCalls++;
      return fake;
    });
    const req = {
      board: createInitialBoard(),
      player: 'WHITE' as Player,
      dice: [3, 1],
      difficulty: 'SKILLED' as const,
    };
    const r1 = await requestAIMove(req);
    const r2 = await requestAIMove(req);
    expect(r1.sequence).toEqual(sentinel);
    expect(r2.sequence).toEqual(sentinel);
    expect(factoryCalls).toBe(1);
    expect(posted.length).toBe(2);
  });
});
