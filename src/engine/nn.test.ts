import { describe, expect, it } from 'vitest';
import { createInitialBoard } from './constants';
import {
  NN_INPUTS,
  encodeFeatures,
  encodeWeightsB64,
  decodeWeightsB64,
  forward,
  isRacePosition,
} from './nn';
import { initWeights } from './trainer';

describe('neural evaluator', () => {
  it('encodes the initial board from the mover perspective', () => {
    const f = encodeFeatures(createInitialBoard(), 'WHITE');
    expect(f.length).toBe(NN_INPUTS);
    // own: rel 23 x2, rel 12 x5, rel 7 x3, rel 5 x5
    expect(f[23 * 6]).toBe(1);
    expect(f[23 * 6 + 1]).toBe(1);
    expect(f[23 * 6 + 2]).toBe(0);
    expect(f[5 * 6]).toBe(1);
    expect(f[5 * 6 + 1]).toBe(1);
    expect(f[5 * 6 + 2]).toBe(1);
    expect(f[12 * 6 + 2]).toBe(1);
    expect(f[7 * 6 + 2]).toBe(1);
    // opponent: rel 0 x2, rel 11 x5, rel 16 x3, rel 18 x5
    expect(f[0 * 6 + 3]).toBe(1);
    expect(f[0 * 6 + 4]).toBe(1);
    expect(f[0 * 6 + 5]).toBe(0);
    expect(f[11 * 6]).toBe(0);
    expect(f[11 * 6 + 5]).toBe(1);
    expect(f[149]).toBe(0);
    expect(isRacePosition(createInitialBoard())).toBe(false);
  });

  it('is perspective-consistent under colour swap', () => {
    const board = createInitialBoard();
    const swapOwner = (o: 'WHITE' | 'BLACK' | null) =>
      o === 'WHITE' ? ('BLACK' as const) : o === 'BLACK' ? ('WHITE' as const) : null;
    const swapped = {
      ...board,
      points: Array.from({ length: 24 }, (_, i) => {
        const src = board.points[23 - i];
        return { owner: swapOwner(src.owner), count: src.count };
      }),
      bar: { WHITE: board.bar.BLACK, BLACK: board.bar.WHITE },
      borneOff: { WHITE: board.borneOff.BLACK, BLACK: board.borneOff.WHITE },
    };
    const fw = encodeFeatures(swapped, 'BLACK');
    const fb = encodeFeatures(board, 'WHITE');
    expect(Array.from(fw)).toEqual(Array.from(fb));
  });

  it('roundtrips weights and validates payload', () => {
    const w = initWeights(8, 7);
    const w2 = decodeWeightsB64(encodeWeightsB64(w));
    expect(w2.b1.length).toBe(8);
    expect(w2.w2.length).toBe(8);
    expect(Array.from(w2.w1).every((v, i) => Math.abs(v - w.w1[i]) < 1e-6)).toBe(true);
    expect(() => decodeWeightsB64('AAAA')).toThrow();
  });

  it('computes a deterministic finite forward pass', () => {
    const w = initWeights(8, 3);
    const x = encodeFeatures(createInitialBoard(), 'WHITE');
    const a = forward(w, x);
    const b = forward(w, x);
    expect(Number.isFinite(a)).toBe(true);
    expect(a).toBe(b);
    const zero = initWeights(8, 1);
    zero.w1.fill(0);
    zero.b1.fill(0);
    zero.w2.fill(0);
    zero.b2[0] = 0.25;
    expect(forward(zero, x)).toBeCloseTo(0.25, 5);
    const race = {
      points: Array.from({ length: 24 }, (_, i) =>
        i === 1 ? { owner: 'WHITE' as const, count: 5 } : i === 20 ? { owner: 'BLACK' as const, count: 5 } : { owner: null, count: 0 }
      ),
      bar: { WHITE: 0, BLACK: 0 },
      borneOff: { WHITE: 10, BLACK: 10 },
      lockedHomeHitPoints: [],
    };
    expect(isRacePosition(race)).toBe(true);
  });
});
