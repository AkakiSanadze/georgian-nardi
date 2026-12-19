/// <reference lib="webworker" />
import { chooseBestMoveSequence } from './ai';
import type { AIMoveOptions } from './ai';
import { generateLegalTurnSequences } from './rules';
import { AIDifficulty, BoardState, MoveSequence, Player } from './types';

export interface AIWorkerRequest {
  id: number;
  board: BoardState;
  player: Player;
  dice: number[];
  difficulty: AIDifficulty;
  personality?: 'CAUTIOUS' | 'BALANCED' | 'AGGRESSIVE' | 'MASTER';
  options: AIMoveOptions;
}

export interface AIWorkerResponse {
  id: number;
  sequence: MoveSequence | null;
  noMoves: boolean;
  ms: number;
}

self.onmessage = (event: MessageEvent<AIWorkerRequest>) => {
  const { id, board, player, dice, difficulty, personality, options } = event.data;
  const t0 = performance.now();
  const sequences = generateLegalTurnSequences(board, player, dice, !!options.forbidHitAndHideInHome);
  if (sequences.length === 0) {
    (self as unknown as Worker).postMessage({
      id,
      sequence: null,
      noMoves: true,
      ms: performance.now() - t0,
    } as AIWorkerResponse);
    return;
  }
  const sequence = chooseBestMoveSequence(board, player, sequences, difficulty, personality, options);
  (self as unknown as Worker).postMessage({
    id,
    sequence,
    noMoves: false,
    ms: performance.now() - t0,
  } as AIWorkerResponse);
};
