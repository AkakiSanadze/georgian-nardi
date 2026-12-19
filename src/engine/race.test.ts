import { describe, it } from 'vitest';
import { expectedTurnsToBearOff, raceEquity } from './race';
import type { BoardState, Player } from './types';
import { createInitialBoard } from './constants';

const empty = (): BoardState => ({ points: Array.from({length:24},()=>({owner:null as Player|null,count:0})), bar:{WHITE:0,BLACK:0}, borneOff:{WHITE:0,BLACK:0}, lockedHomeHitPoints:[] });
describe('race', () => {
  it('basic', () => {
    const b = empty();
    b.points[0] = { owner: 'WHITE', count: 1 };
    b.borneOff.WHITE = 14;
    b.points[23] = { owner: 'BLACK', count: 1 };
    b.borneOff.BLACK = 14;
    console.log('E dist1 white', expectedTurnsToBearOff(b,'WHITE'), 'black', expectedTurnsToBearOff(b,'BLACK'));
    const b2 = empty();
    b2.points[18] = { owner: 'BLACK', count: 1 }; b2.borneOff.BLACK = 14;
    b2.points[23] = { owner: 'WHITE', count: 1 }; b2.borneOff.WHITE = 14;
    console.log('E black dist6', expectedTurnsToBearOff(b2,'BLACK'));
    const b3 = empty();
    b3.points[0] = { owner: 'WHITE', count: 4 }; b3.points[5] = { owner: 'WHITE', count: 1 }; b3.borneOff.WHITE = 10;
    b3.points[18] = { owner: 'BLACK', count: 4 }; b3.points[23] = { owner: 'BLACK', count: 1 }; b3.borneOff.BLACK = 10;
    const t0 = performance.now();
    console.log('race eq', raceEquity(b3,'WHITE'), raceEquity(b3,'BLACK'), 'ms', (performance.now()-t0).toFixed(1));
    console.log('initial race?', raceEquity(createInitialBoard(), 'WHITE'));
  });
});
