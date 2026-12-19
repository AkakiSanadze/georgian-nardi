import { createInitialBoard } from './constants';
import {
  applySingleMove,
  generateLegalTurnSequences,
  getOpponent,
  isKoksiLoss,
  isRoundWon,
  serializeBoardState,
} from './rules';
import { BoardState, MoveSequence, Player } from './types';
import { NN_INPUTS, NNWeights, encodeFeatures, forwardWithHidden } from './nn';
import { mulberry32 } from './random';

export const initWeights = (hidden: number, seed: number): NNWeights => {
  const rng = mulberry32(seed);
  const w1 = new Float32Array(hidden * NN_INPUTS);
  const s1 = Math.sqrt(2 / NN_INPUTS);
  for (let i = 0; i < w1.length; i++) w1[i] = (rng() * 2 - 1) * s1;
  const b1 = new Float32Array(hidden);
  const w2 = new Float32Array(hidden);
  const s2 = Math.sqrt(2 / hidden);
  for (let j = 0; j < hidden; j++) w2[j] = (rng() * 2 - 1) * s2;
  const b2 = new Float32Array(1);
  return { w1, b1, w2, b2 };
};

export interface TrainerConfig {
  games: number;
  seed: number;
  hidden: number;
  alpha: number;
  lambda: number;
  epsilon: number;
  weights?: NNWeights;
  onGameComplete?: (done: number, info: { whiteWins: number; avgTurns: number }, weights: NNWeights) => void;
}

export interface TrainingResult {
  weights: NNWeights;
  games: number;
  whiteWins: number;
  avgTurns: number;
  hidden: number;
  seed: number;
}

const terminalReward = (board: BoardState, winner: Player): number => {
  const loser = getOpponent(winner);
  if (board.borneOff[loser] > 0) return 1;
  return isKoksiLoss(board, loser) ? 3 : 2;
};

export const trainNN = (cfg: TrainerConfig): TrainingResult => {
  const start = cfg.weights ?? initWeights(cfg.hidden, cfg.seed);
  const hidden = start.b1.length;
  const total = start.w1.length + hidden + start.w2.length + 1;
  const flat = new Float32Array(total);
  flat.set(start.w1, 0);
  flat.set(start.b1, start.w1.length);
  flat.set(start.w2, start.w1.length + hidden);
  flat[total - 1] = start.b2[0];
  const w: NNWeights = {
    w1: flat.subarray(0, start.w1.length),
    b1: flat.subarray(start.w1.length, start.w1.length + hidden),
    w2: flat.subarray(start.w1.length + hidden, total - 1),
    b2: flat.subarray(total - 1),
  };
  const trace = new Float32Array(total);
  const xBuf = new Float32Array(NN_INPUTS);
  const hBuf = new Float32Array(hidden);
  const rng = mulberry32(cfg.seed ^ 0x9e3779b9);
  const b1Off = hidden * NN_INPUTS;
  const w2Off = b1Off + hidden;
  const b2Off = w2Off + hidden;

  const updateTrace = (lambda: number, x: Float32Array, h: Float32Array) => {
    for (let i = 0; i < trace.length; i++) trace[i] *= lambda;
    for (let j = 0; j < hidden; j++) trace[w2Off + j] += h[j];
    trace[b2Off] += 1;
    for (let j = 0; j < hidden; j++) {
      if (h[j] <= 0) continue;
      const d = w.w2[j];
      trace[b1Off + j] += d;
      const off = j * NN_INPUTS;
      for (let i = 0; i < NN_INPUTS; i++) {
        if (x[i] !== 0) trace[off + i] += d * x[i];
      }
    }
  };
  const applyUpdate = (delta: number) => {
    const clipped = Math.max(-4, Math.min(4, delta));
    const step = cfg.alpha * clipped;
    for (let i = 0; i < flat.length; i++) {
      const t = Math.max(-4, Math.min(4, trace[i]));
      flat[i] = Math.max(-6, Math.min(6, flat[i] + step * t));
    }
  };

  let whiteWins = 0;
  let totalTurns = 0;

  for (let game = 0; game < cfg.games; game++) {
    let board: BoardState = createInitialBoard();
    let turn: Player = 'WHITE';
    trace.fill(0);
    let turns = 0;
    let finished = false;
    while (!finished && turns < 400) {
      turns++;
      const x = encodeFeatures(board, turn, xBuf).slice();
      const v = forwardWithHidden(w, x, hBuf);
      const hAtState = hBuf.slice();

      const d1 = Math.floor(rng() * 6) + 1;
      const d2 = Math.floor(rng() * 6) + 1;
      const dice = d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
      const legal = generateLegalTurnSequences(board, turn, dice, false);
      const opp = getOpponent(turn);
      let target: number;
      let nextBoard = board;
      let winner: Player | null = null;

      if (legal.length === 0) {
        encodeFeatures(board, opp, xBuf);
        target = -forwardWithHidden(w, xBuf, hBuf);
      } else {
        const outcomes: { seq: MoveSequence; end: BoardState; score: number; terminal: number | null }[] = [];
        const seen = new Set<string>();
        for (const seq of legal) {
          let b = board;
          for (const m of seq.moves) b = applySingleMove(b, turn, m, false);
          const end: BoardState = { ...b, lockedHomeHitPoints: [] };
          const key = serializeBoardState(end);
          if (seen.has(key)) continue;
          seen.add(key);
          if (isRoundWon(end, turn)) {
            const r = terminalReward(end, turn);
            outcomes.push({ seq, end, score: r, terminal: r });
          } else {
            encodeFeatures(end, opp, xBuf);
            outcomes.push({ seq, end, score: -forwardWithHidden(w, xBuf, hBuf), terminal: null });
          }
        }
        let chosen = outcomes[0];
        if (rng() < cfg.epsilon) {
          chosen = outcomes[Math.floor(rng() * outcomes.length)];
        } else {
          for (const o of outcomes) if (o.score > chosen.score) chosen = o;
        }
        if (chosen.terminal !== null) {
          target = chosen.terminal;
          winner = turn;
          finished = true;
        } else {
          encodeFeatures(chosen.end, opp, xBuf);
          target = -forwardWithHidden(w, xBuf, hBuf);
          nextBoard = chosen.end;
        }
      }

      const delta = target - v;
      updateTrace(cfg.lambda, x, hAtState);
      applyUpdate(delta);

      if (winner) {
        if (winner === 'WHITE') whiteWins++;
      } else {
        board = nextBoard;
        turn = getOpponent(turn);
      }
    }
    totalTurns += turns;
    cfg.onGameComplete?.(game + 1, { whiteWins, avgTurns: totalTurns / (game + 1) }, w);
  }

  return {
    weights: w,
    games: cfg.games,
    whiteWins,
    avgTurns: cfg.games > 0 ? totalTurns / cfg.games : 0,
    hidden,
    seed: cfg.seed,
  };
};