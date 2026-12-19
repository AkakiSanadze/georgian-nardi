import { describe, it } from 'vitest';
import { createInitialBoard } from './constants';
import { NN_WEIGHTS } from './nnWeights';
import { makeNNEvaluator, turnOutcomes } from './search';
import { BoardState, Player } from './types';

const emptyBoard = (): BoardState => ({
  points: Array.from({ length: 24 }, () => ({ owner: null as Player | null, count: 0 })),
  bar: { WHITE: 0, BLACK: 0 },
  borneOff: { WHITE: 0, BLACK: 0 },
  lockedHomeHitPoints: [],
});

describe('net debug', () => {
  it('values and opening choices', () => {
    const ev = makeNNEvaluator(NN_WEIGHTS);
    const b = createInitialBoard();
    console.log('initial WHITE', ev(b, 'WHITE').toFixed(4), 'BLACK', ev(b, 'BLACK').toFixed(4));
    // ahead WHITE: 8 checkers borne off vs 0
    const ahead = emptyBoard();
    ahead.points[0] = { owner: 'WHITE', count: 7 };
    ahead.borneOff.WHITE = 8;
    ahead.points[23] = { owner: 'BLACK', count: 15 };
    console.log('ahead WHITE ev', ev(ahead, 'WHITE').toFixed(3), 'behind BLACK ev', ev(ahead, 'BLACK').toFixed(3));
    // opening 3-1 outcomes for BLACK
    const outs = turnOutcomes(b, 'BLACK', [3, 1], false);
    const rows = outs.map((o) => ({
      moves: o.seq.moves.map((m) => `${m.from}>${m.to}`).join(','),
      to: o.seq.moves.map((m) => m.to).join(','),
      vMoveTurnCorrect: -ev(o.end, 'WHITE'),
      vMover: ev(o.end, 'BLACK'),
    }));
    rows.sort((x, y) => y.vMoveTurnCorrect - x.vMoveTurnCorrect);
    for (const r of rows.slice(0, 6)) console.log(JSON.stringify(r));
    rows.sort((x, y) => y.vMover - x.vMover);
    console.log('by vMover top:');
    for (const r of rows.slice(0, 4)) console.log(JSON.stringify(r));
    const mkPoint = rows.find((r) => r.to === '19');
    console.log('5-point candidate', JSON.stringify(mkPoint), 'rankTurnCorrect', outs.map(o=>({to:o.seq.moves.map(m=>m.to).join(','), v:-ev(o.end,'WHITE')})).sort((a,b)=>b.v-a.v).findIndex(r=>r.to==='19'));
  });
});
