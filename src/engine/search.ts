import { applySequence } from './turnUtils';
import { NN_INPUTS, NNWeights, encodeFeatures, forward } from './nn';
import { BoardState, MoveSequence, Player } from './types';
import {
  generateLegalTurnSequences,
  getOpponent,
  isKoksiLoss,
  serializeBoardState,
} from './rules';

export const DICE_OUTCOMES: { d1: number; d2: number; count: number }[] = [];
for (let d1 = 1; d1 <= 6; d1++) {
  for (let d2 = d1; d2 <= 6; d2++) {
    DICE_OUTCOMES.push({ d1, d2, count: d1 === d2 ? 1 : 2 });
  }
}

export type Evaluator = (board: BoardState, player: Player) => number;

export interface SearchOptions {
  depth: number; // future turns after the root move (0 = static 1-ply, 1 = opponent replies once)
  evaluator: Evaluator;
  forbidHitAndHideInHome?: boolean;
  timeBudgetMs?: number;
  rootBeam?: number;
  replyBeam?: number;
}

export interface SearchResult {
  seq: MoveSequence;
  score: number;
  nodes: number;
  ms: number;
  depthCompleted: number;
}

export interface TurnOutcome {
  seq: MoveSequence;
  end: BoardState;
  key: string;
}

export const turnOutcomes = (
  board: BoardState,
  player: Player,
  dice: number[],
  forbidHitAndHideInHome = false
): TurnOutcome[] => {
  const sequences = generateLegalTurnSequences(board, player, dice, forbidHitAndHideInHome);
  const seen = new Set<string>();
  const out: TurnOutcome[] = [];
  for (const seq of sequences) {
    let end = applySequence(board, player, seq.moves, forbidHitAndHideInHome);
    end = { ...end, lockedHomeHitPoints: [] };
    const key = serializeBoardState(end);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ seq, end, key });
  }
  return out;
};

export const terminalScore = (board: BoardState, winner: Player): number => {
  const loser = getOpponent(winner);
  if (board.borneOff[loser] > 0) return 1;
  return isKoksiLoss(board, loser) ? 3 : 2;
};

class TimeoutError extends Error {}

export const searchBestSequence = (
  board: BoardState,
  player: Player,
  legalSequences: MoveSequence[],
  opts: SearchOptions
): SearchResult | null => {
  if (legalSequences.length === 0) return null;
  const forbid = opts.forbidHitAndHideInHome ?? false;
  const deadline =
    opts.timeBudgetMs && opts.timeBudgetMs > 0 ? performance.now() + opts.timeBudgetMs : Infinity;
  const t0 = performance.now();
  const valueMemo = new Map<string, number>();
  const outcomeMemo = new Map<string, TurnOutcome[]>();
  const evalMemo = new Map<string, number>();
  let nodes = 0;

  const evalStatic = (b: BoardState, p: Player): number => {
    const key = `${p}|${serializeBoardState(b)}`;
    let v = evalMemo.get(key);
    if (v === undefined) {
      const opp = getOpponent(p);
      if (b.borneOff[p] === 15) v = terminalScore(b, p);
      else if (b.borneOff[opp] === 15) v = -terminalScore(b, opp);
      else v = opts.evaluator(b, p);
      evalMemo.set(key, v);
    }
    return v;
  };

  const outcomesFor = (b: BoardState, p: Player, dice: number[]): TurnOutcome[] => {
    const key = `${p}|${[...dice].sort().join('')}|${serializeBoardState(b)}`;
    let out = outcomeMemo.get(key);
    if (!out) {
      out = turnOutcomes(b, p, dice, forbid);
      outcomeMemo.set(key, out);
    }
    return out;
  };

  const valueForTurn = (b: BoardState, turn: Player, depth: number): number => {
    const opp = getOpponent(turn);
    if (b.borneOff[turn] === 15) return terminalScore(b, turn);
    if (b.borneOff[opp] === 15) return -terminalScore(b, opp);
    if (depth <= 0) return evalStatic(b, turn);
    const key = `${turn}|${depth}|${serializeBoardState(b)}`;
    const cached = valueMemo.get(key);
    if (cached !== undefined) return cached;

    let total = 0;
    for (const { d1, d2, count } of DICE_OUTCOMES) {
      nodes++;
      if ((nodes & 255) === 0 && performance.now() > deadline) throw new TimeoutError();
      const dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
      let outcomes = outcomesFor(b, turn, dice);
      if (outcomes.length === 0) {
        total += count * -valueForTurn(b, opp, depth - 1);
        continue;
      }
      if (depth >= 2 && opts.replyBeam && outcomes.length > opts.replyBeam) {
        outcomes = outcomes
          .map((o) => ({
            o,
            s: o.end.borneOff[turn] === 15 ? terminalScore(o.end, turn) : -evalStatic(o.end, opp),
          }))
          .sort((a, b2) => b2.s - a.s)
          .slice(0, opts.replyBeam)
          .map((e) => e.o);
      }
      let bestForTurn = -Infinity;
      for (const o of outcomes) {
        const v =
          o.end.borneOff[turn] === 15
            ? terminalScore(o.end, turn)
            : -valueForTurn(o.end, opp, depth - 1);
        if (v > bestForTurn) bestForTurn = v;
      }
      total += count * bestForTurn;
    }
    const result = total / 36;
    if (valueMemo.size > 300000) valueMemo.clear();
    valueMemo.set(key, result);
    return result;
  };

  interface Candidate {
    seq: MoveSequence;
    end: BoardState;
    key: string;
    staticScore: number;
  }
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  for (const seq of legalSequences) {
    let end = applySequence(board, player, seq.moves, forbid);
    end = { ...end, lockedHomeHitPoints: [] };
    const key = serializeBoardState(end);
    if (seen.has(key)) continue;
    seen.add(key);
    // end is the state with the OPPONENT to move, so the turn-correct value for `player`
    // is minus the evaluator's value for the opponent.
    const staticScore =
      end.borneOff[player] === 15
        ? terminalScore(end, player)
        : -opts.evaluator(end, getOpponent(player));
    candidates.push({ seq, end, key, staticScore });
  }
  candidates.sort((a, b) => b.staticScore - a.staticScore);
  const beamPool =
    opts.rootBeam && opts.rootBeam > 0 ? candidates.slice(0, opts.rootBeam) : candidates;

  let best = beamPool[0];
  let bestScore = best.staticScore;
  let depthCompleted = 0;
  for (let d = 1; d <= opts.depth; d++) {
    let iterBest: Candidate | null = null;
    let iterScore = -Infinity;
    try {
      for (const c of beamPool) {
        const v =
          c.end.borneOff[player] === 15
            ? terminalScore(c.end, player)
            : -valueForTurn(c.end, getOpponent(player), d);
        if (v > iterScore) {
          iterScore = v;
          iterBest = c;
        }
      }
    } catch (e) {
      if (e instanceof TimeoutError) break;
      throw e;
    }
    if (iterBest) {
      best = iterBest;
      bestScore = iterScore;
      depthCompleted = d;
    }
  }
  return {
    seq: best.seq,
    score: bestScore,
    nodes,
    ms: performance.now() - t0,
    depthCompleted,
  };
};
export const makeNNEvaluator = (weights: NNWeights): Evaluator => {
  const x = new Float32Array(NN_INPUTS);
  const hidden = new Float32Array(weights.b1.length);
  return (board, player) => {
    encodeFeatures(board, player, x);
    return forward(weights, x, hidden);
  };
};
