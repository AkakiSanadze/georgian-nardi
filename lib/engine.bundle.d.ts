import type { AIMoveOptions } from '../src/engine/ai';
import type { AIDifficulty, BoardState, MoveSequence, Player } from '../src/engine/types';

export declare function chooseBestMoveSequence(
  board: BoardState,
  player: Player,
  legalSequences: MoveSequence[],
  difficulty: AIDifficulty,
  personality?: 'CAUTIOUS' | 'BALANCED' | 'AGGRESSIVE' | 'MASTER',
  options?: AIMoveOptions
): MoveSequence | null;

export declare function generateLegalTurnSequences(
  board: BoardState,
  player: Player,
  availableDice: number[],
  forbidHitAndHideInHome?: boolean
): MoveSequence[];
