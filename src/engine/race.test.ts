import { describe, expect, it } from 'vitest';
import { createInitialBoard } from './constants';
import { expectedTurnsToBearOff, raceEquity } from './race';
import { BoardState, Player } from './types';

const empty = (): BoardState => ({
  points: Array.from({ length: 24 }, () => ({ owner: null as Player | null, count: 0 })),
  bar: { WHITE: 0, BLACK: 0 },
  borneOff: { WHITE: 0, BLACK: 0 },
  lockedHomeHitPoints: [],
});

describe('race evaluator', () => {
  it('computes exact expected bear-off rolls for simple positions', () => {
    const b = empty();
    b.points[0] = { owner: 'WHITE', count: 1 };
    b.borneOff.WHITE = 14;
    b.points[23] = { owner: 'BLACK', count: 1 };
    b.borneOff.BLACK = 14;
    expect(expectedTurnsToBearOff(b, 'WHITE')).toBeCloseTo(1, 5);
    expect(expectedTurnsToBearOff(b, 'BLACK')).toBeCloseTo(1, 5);

    const b2 = empty();
    b2.points[18] = { owner: 'BLACK', count: 1 }; // black distance 6
    b2.borneOff.BLACK = 14;
    b2.points[23] = { owner: 'WHITE', count: 1 };
    b2.borneOff.WHITE = 14;
    expect(expectedTurnsToBearOff(b2, 'BLACK')).toBeCloseTo(1.25, 5);
  });

  it('produces antisymmetric race equity and zero on symmetric races', () => {
    const b = empty();
    b.points[0] = { owner: 'WHITE', count: 4 };
    b.points[5] = { owner: 'WHITE', count: 1 };
    b.borneOff.WHITE = 10;
    b.points[18] = { owner: 'BLACK', count: 4 };
    b.points[23] = { owner: 'BLACK', count: 1 };
    b.borneOff.BLACK = 10;
    const w = raceEquity(b, 'WHITE');
    expect(w).toBeGreaterThan(0);
    expect(raceEquity(b, 'BLACK')).toBeCloseTo(-w, 6);
    expect(raceEquity(createInitialBoard(), 'WHITE')).toBe(0);
  });
});
