import { BoardState, Player } from './types';
import { getOpponent } from './rules';

type RaceState = [number, number, number, number, number, number];

const DICE_OUTCOMES: { d1: number; d2: number; count: number }[] = [];
for (let d1 = 1; d1 <= 6; d1++) {
  for (let d2 = d1; d2 <= 6; d2++) {
    DICE_OUTCOMES.push({ d1, d2, count: d1 === d2 ? 1 : 2 });
  }
}

const relDistance = (player: Player, point: number): number =>
  player === 'WHITE' ? point + 1 : 24 - point;

export const raceStateOf = (board: BoardState, player: Player): RaceState => {
  const s: RaceState = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 24; i++) {
    const pt = board.points[i];
    if (pt.owner !== player || pt.count === 0) continue;
    const d = relDistance(player, i);
    if (d >= 1 && d <= 6) s[d - 1] += pt.count;
  }
  return s;
};

const raceMoves = (s: RaceState, die: number): RaceState[] => {
  const out: RaceState[] = [];
  for (let dist = 1; dist <= 6; dist++) {
    if (s[dist - 1] === 0) continue;
    if (dist === die) {
      const ns = [...s] as RaceState;
      ns[dist - 1]--;
      out.push(ns);
    } else if (dist > die) {
      const ns = [...s] as RaceState;
      ns[dist - 1]--;
      ns[dist - die - 1]++;
      out.push(ns);
    } else {
      let further = false;
      for (let k = dist; k < 6; k++) if (s[k] > 0) further = true;
      if (!further) {
        const ns = [...s] as RaceState;
        ns[dist - 1]--;
        out.push(ns);
      }
    }
  }
  return out;
};

const raceMemo = new Map<string, number>();

const expectedRolls = (state: RaceState): number => {
  if (state.every((c) => c === 0)) return 0;
  const key = state.join(',');
  const memo = raceMemo.get(key);
  if (memo !== undefined) return memo;

  let total = 0;
  for (const { d1, d2, count } of DICE_OUTCOMES) {
    const dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
    let bestMaxDice = -1;
    let bestSum = 0;
    let bestWays = 0;
    const finishBranch = (e: number, usedMoves: number) => {
      if (usedMoves > bestMaxDice) {
        bestMaxDice = usedMoves;
        bestSum = e;
        bestWays = 1;
      } else if (usedMoves === bestMaxDice) {
        bestSum += e;
        bestWays++;
      }
    };
    const explore = (s: RaceState, rem: number[], usedMoves: number) => {
      if (rem.length === 0) {
        finishBranch(expectedRolls(s), usedMoves);
        return;
      }
      let any = false;
      const tried = new Set<number>();
      for (let i = 0; i < rem.length; i++) {
        if (tried.has(rem[i])) continue;
        tried.add(rem[i]);
        const nexts = raceMoves(s, rem[i]);
        for (const ns of nexts) {
          any = true;
          explore(ns, [...rem.slice(0, i), ...rem.slice(i + 1)], usedMoves + 1);
        }
      }
      if (!any) finishBranch(expectedRolls(s), usedMoves);
    };
    explore(state, dice, 0);
    const avg = bestWays > 0 ? bestSum / bestWays : expectedRolls(state);
    total += (count / 36) * avg;
  }
  const result = 1 + total;
  if (raceMemo.size > 100000) raceMemo.clear();
  raceMemo.set(key, result);
  return result;
};

export const expectedTurnsToBearOff = (board: BoardState, player: Player): number => {
  for (let i = 0; i < 24; i++) {
    const pt = board.points[i];
    if (pt.owner !== player || pt.count === 0) continue;
    if (relDistance(player, i) > 6) {
      // Not all checkers in home yet: approximate with pip distance / 8.5
      return 1 + board.borneOff[player] * 0;
    }
  }
  return expectedRolls(raceStateOf(board, player));
};

/** Points-equity style race evaluation from `player`'s perspective. */
export const raceEquity = (board: BoardState, player: Player): number => {
  if (board.borneOff[player] === 15) return 3; // terminal wins handled by caller usually
  const opp = getOpponent(player);
  if (board.borneOff[opp] === 15) return -3;
  if (board.bar.WHITE > 0 || board.bar.BLACK > 0) return 0;
  let myE = 0;
  let oppE = 0;
  let mineHome = true;
  let oppHome = true;
  for (let i = 0; i < 24; i++) {
    const pt = board.points[i];
    if (pt.count === 0) continue;
    if (pt.owner === 'WHITE') {
      const d = i + 1;
      if (d > 6) mineHome = false;
      myE += pt.count * d * (1 / 8.5);
    } else {
      const d = 24 - i;
      if (d > 6) oppHome = false;
      oppE += pt.count * d * (1 / 8.5);
    }
  }
  const me = player === 'WHITE' ? myE : oppE;
  const them = player === 'WHITE' ? oppE : myE;
  const myHome = player === 'WHITE' ? mineHome : oppHome;
  const theirHome = player === 'WHITE' ? oppHome : mineHome;
  const eMe = myHome ? expectedRolls(raceStateOf(board, player)) : 1 + me;
  const eThem = theirHome ? expectedRolls(raceStateOf(board, opp)) : 1 + them;
  let value = (eThem - eMe) * 0.45;
  if (board.borneOff[opp] === 0 && eThem - eMe > 1.5) value += 0.35;
  if (board.borneOff[player] === 0 && eMe - eThem > 1.5) value -= 0.35;
  return value;
};
