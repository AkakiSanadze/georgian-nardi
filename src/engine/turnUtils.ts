import { cloneBoard, getOpponent } from './rules';
import { BoardState, MoveSequence, Player } from './types';

/**
 * Applies a whole legal turn sequence on a single cloned board.
 * Must be byte-for-byte equivalent to chaining applySingleMove(...) with the same `forbid` flag.
 */
export const applySequence = (
  board: BoardState,
  player: Player,
  moves: MoveSequence['moves'],
  forbidHitAndHideInHome = false
): BoardState => {
  const next = cloneBoard(board);
  const opponent = getOpponent(player);
  for (const move of moves) {
    if (move.from === 'BAR') {
      next.bar[player]--;
    } else {
      const src = next.points[move.from];
      src.count--;
      if (src.count === 0) src.owner = null;
    }
    if (move.to === 'OFF') {
      next.borneOff[player]++;
    } else {
      if (move.isHit) {
        next.bar[opponent]++;
        next.points[move.to].count = 0;
        next.points[move.to].owner = null;
      }
      next.points[move.to].owner = player;
      next.points[move.to].count++;
      if (forbidHitAndHideInHome && move.isHomeBoardHit && !next.lockedHomeHitPoints.includes(move.to)) {
        next.lockedHomeHitPoints.push(move.to);
      }
    }
  }
  return next;
};