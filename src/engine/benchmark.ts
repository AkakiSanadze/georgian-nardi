import { createInitialBoard } from './constants';
import { mulberry32 } from './random';
import { applySingleMove, generateLegalTurnSequences, isRoundWon } from './rules';
import { BoardState, MoveSequence, Player } from './types';

export type Strategy = (
  board: BoardState,
  player: Player,
  dice: number[],
  legalSequences: MoveSequence[]
) => MoveSequence | null;

export interface GameResult {
  winner: Player;
  whiteWon: boolean;
  turns: number;
  legalTurns: number;
}

export const playSeededGame = (
  white: Strategy,
  black: Strategy,
  seed: number,
  forbidHitAndHideInHome = false
): GameResult => {
  const rng = mulberry32(seed);
  let board = createInitialBoard();
  let turn: Player = 'WHITE';
  let turns = 0;
  let legalTurns = 0;
  while (turns < 400) {
    turns++;
    const d1 = Math.floor(rng() * 6) + 1;
    const d2 = Math.floor(rng() * 6) + 1;
    const dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
    const legalSequences = generateLegalTurnSequences(board, turn, dice, forbidHitAndHideInHome);
    if (legalSequences.length > 0) {
      legalTurns++;
      const strategy = turn === 'WHITE' ? white : black;
      const chosen = strategy(board, turn, dice, legalSequences);
      if (!chosen) throw new Error(`strategy returned null (seed ${seed}, turn ${turns})`);
      for (const move of chosen.moves) {
        board = applySingleMove(board, turn, move, forbidHitAndHideInHome);
        if (isRoundWon(board, turn)) {
          return { winner: turn, whiteWon: turn === 'WHITE', turns, legalTurns };
        }
      }
    }
    board = { ...board, lockedHomeHitPoints: [] };
    turn = turn === 'WHITE' ? 'BLACK' : 'WHITE';
  }
  throw new Error(`game seed ${seed} exceeded 400 turns`);
};

export interface MatchResult {
  games: number;
  aWins: number;
  bWins: number;
  rate: number;
}

export const runMatch = (a: Strategy, b: Strategy, games: number, seedBase: number): MatchResult => {
  let aWins = 0;
  for (let i = 0; i < games; i++) {
    if (playSeededGame(a, b, seedBase + i).whiteWon) aWins++;
  }
  return { games, aWins, bWins: games - aWins, rate: aWins / games };
};