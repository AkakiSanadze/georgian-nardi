import { BoardState, Player } from './types';
import { getOpponent } from './rules';

export const NN_INPUTS = 150;

export interface NNWeights {
  w1: Float32Array; // hidden * NN_INPUTS (row-major)
  b1: Float32Array; // hidden
  w2: Float32Array; // hidden
  b2: Float32Array; // length 1
}

export const isRacePosition = (board: BoardState): boolean => {
  if (board.bar.WHITE > 0 || board.bar.BLACK > 0) return false;
  let maxWhite = -1;
  let minBlack = 24;
  for (let i = 0; i < 24; i++) {
    const pt = board.points[i];
    if (pt.count === 0) continue;
    if (pt.owner === 'WHITE' && i > maxWhite) maxWhite = i;
    if (pt.owner === 'BLACK' && i < minBlack) minBlack = i;
  }
  return maxWhite === -1 || minBlack === 24 || maxWhite < minBlack;
};

export const encodeFeatures = (
  board: BoardState,
  player: Player,
  out: Float32Array = new Float32Array(NN_INPUTS)
): Float32Array => {
  out.fill(0);
  const opp = getOpponent(player);
  let myPip = 0;
  let oppPip = 0;
  for (let point = 0; point < 24; point++) {
    const pt = board.points[point];
    const rel = player === 'WHITE' ? point : 23 - point;
    const base = rel * 6;
    if (pt.owner === player) {
      if (pt.count >= 1) out[base] = 1;
      if (pt.count >= 2) out[base + 1] = 1;
      if (pt.count >= 3) out[base + 2] = 1;
      myPip += pt.count * (rel + 1);
    } else if (pt.owner === opp) {
      if (pt.count >= 1) out[base + 3] = 1;
      if (pt.count >= 2) out[base + 4] = 1;
      if (pt.count >= 3) out[base + 5] = 1;
      // opponent distance is measured in the opponent's own direction
      oppPip += pt.count * (24 - rel);
    }
  }
  out[144] = Math.min(2, board.bar[player]) / 2;
  out[145] = Math.min(2, board.bar[opp]) / 2;
  out[146] = board.borneOff[player] / 15;
  out[147] = board.borneOff[opp] / 15;
  out[148] = (oppPip + board.bar[opp] * 25 - (myPip + board.bar[player] * 25)) / 150;
  out[149] = isRacePosition(board) ? 1 : 0;
  return out;
};

export const forwardWithHidden = (
  w: NNWeights,
  x: Float32Array,
  hidden: Float32Array
): number => {
  const h = w.b1.length;
  for (let j = 0; j < h; j++) {
    let sum = w.b1[j];
    const off = j * NN_INPUTS;
    for (let i = 0; i < NN_INPUTS; i++) sum += w.w1[off + i] * x[i];
    hidden[j] = sum > 0 ? sum : 0;
  }
  let out = w.b2[0];
  for (let j = 0; j < h; j++) out += w.w2[j] * hidden[j];
  return out;
};

export const forward = (w: NNWeights, x: Float32Array, hiddenScratch?: Float32Array): number => {
  const hidden =
    hiddenScratch && hiddenScratch.length >= w.b1.length
      ? hiddenScratch
      : new Float32Array(w.b1.length);
  return forwardWithHidden(w, x, hidden);
};

export const encodeWeightsB64 = (w: NNWeights): string => {
  const hidden = w.b1.length;
  const all = new Float32Array(hidden * NN_INPUTS + hidden + hidden + 1);
  all.set(w.w1, 0);
  all.set(w.b1, hidden * NN_INPUTS);
  all.set(w.w2, hidden * NN_INPUTS + hidden);
  all[all.length - 1] = w.b2[0];
  const bytes = new Uint8Array(all.buffer);
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin);
};

export const decodeWeightsB64 = (b64: string): NNWeights => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const all = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4);
  const total = all.length;
  const hidden = (total - 1) / (NN_INPUTS + 2);
  if (!Number.isInteger(hidden) || hidden <= 0) throw new Error('Invalid NN weights payload');
  const w1Len = hidden * NN_INPUTS;
  return {
    w1: all.subarray(0, w1Len),
    b1: all.subarray(w1Len, w1Len + hidden),
    w2: all.subarray(w1Len + hidden, w1Len + 2 * hidden),
    b2: all.subarray(total - 1, total),
  };
};