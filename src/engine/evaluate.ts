import { BoardState, Player } from './types';
import { isRacePosition, NNWeights, encodeFeatures, forward } from './nn';
import { raceEquity } from './race';

export type Evaluating = (board: BoardState, player: Player) => number;

/** NN for contact positions, exact bear-off race evaluator for pure races. */
export const makeEngineEvaluator = (weights: NNWeights): Evaluating => {
  const x = new Float32Array(150);
  const hidden = new Float32Array(weights.b1.length);
  return (board, player) => {
    if (isRacePosition(board)) return raceEquity(board, player);
    encodeFeatures(board, player, x);
    return forward(weights, x, hidden);
  };
};
