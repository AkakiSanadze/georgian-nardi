import { chooseBestMoveSequence } from '../src/engine/ai';
import type { AIMoveOptions } from '../src/engine/ai';
import { generateLegalTurnSequences } from '../src/engine/rules';
import type { AIDifficulty, BoardState, Player } from '../src/engine/types';

// Vercel Node function: AI move selection runs here, never in the player's browser.
export const config = { maxDuration: 10 };

const DIFFICULTIES: ReadonlySet<string> = new Set(['BEGINNER', 'AMATEUR', 'SKILLED', 'GRANDMASTER']);
const PERSONALITIES: ReadonlySet<string> = new Set(['CAUTIOUS', 'BALANCED', 'AGGRESSIVE', 'MASTER']);

type ApiRequest = { method?: string; body?: unknown };
type ApiResponse = {
  status(code: number): ApiResponse;
  json(body: unknown): void;
  setHeader(name: string, value: string): void;
};

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

const isPlayer = (v: unknown): v is Player => v === 'WHITE' || v === 'BLACK';

const isValidBoard = (b: unknown): b is BoardState => {
  if (!b || typeof b !== 'object') return false;
  const board = b as Partial<BoardState> & { points?: unknown };
  if (!Array.isArray(board.points) || board.points.length !== 24) return false;
  for (const p of board.points as unknown[]) {
    if (!p || typeof p !== 'object') return false;
    const pt = p as { owner?: unknown; count?: unknown };
    if (pt.owner !== null && !isPlayer(pt.owner)) return false;
    if (!isInt(pt.count, 0, 15)) return false;
  }
  const bar = board.bar as { WHITE?: unknown; BLACK?: unknown } | undefined;
  if (!bar || !isInt(bar.WHITE, 0, 15) || !isInt(bar.BLACK, 0, 15)) return false;
  const off = board.borneOff as { WHITE?: unknown; BLACK?: unknown } | undefined;
  if (!off || !isInt(off.WHITE, 0, 15) || !isInt(off.BLACK, 0, 15)) return false;
  return true;
};

const sanitizeBoard = (b: BoardState): BoardState => ({
  points: b.points.map((p) => ({ owner: p.owner, count: p.count })),
  bar: { WHITE: b.bar.WHITE, BLACK: b.bar.BLACK },
  borneOff: { WHITE: b.borneOff.WHITE, BLACK: b.borneOff.BLACK },
  lockedHomeHitPoints: Array.isArray(b.lockedHomeHitPoints)
    ? b.lockedHomeHitPoints.filter((p) => isInt(p, 0, 23)).slice(0, 4)
    : [],
});

/** Clamp client-supplied search options so one request cannot burn unbounded CPU. */
const sanitizeOptions = (raw: unknown): AIMoveOptions => {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: AIMoveOptions = {
    forbidHitAndHideInHome: o.forbidHitAndHideInHome === true,
  };
  if (isInt(o.depth, 0, 2)) out.depth = o.depth;
  if (isInt(o.rootBeam, 1, 16)) out.rootBeam = o.rootBeam;
  if (isInt(o.replyBeam, 1, 12)) out.replyBeam = o.replyBeam;
  if (typeof o.timeBudgetMs === 'number' && Number.isFinite(o.timeBudgetMs)) {
    out.timeBudgetMs = Math.min(2000, Math.max(50, Math.round(o.timeBudgetMs)));
  }
  return out;
};

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }

  let body: unknown = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      res.status(400).json({ error: 'invalid_json' });
      return;
    }
  }
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'invalid_body' });
    return;
  }

  const payload = body as {
    board?: unknown;
    player?: unknown;
    dice?: unknown;
    difficulty?: unknown;
    personality?: unknown;
    options?: unknown;
  };

  if (!isValidBoard(payload.board)) {
    res.status(400).json({ error: 'invalid_board' });
    return;
  }
  if (!isPlayer(payload.player)) {
    res.status(400).json({ error: 'invalid_player' });
    return;
  }
  const dice = payload.dice;
  if (
    !Array.isArray(dice) ||
    dice.length < 1 ||
    dice.length > 2 ||
    !dice.every((d) => isInt(d, 1, 6))
  ) {
    res.status(400).json({ error: 'invalid_dice' });
    return;
  }
  if (typeof payload.difficulty !== 'string' || !DIFFICULTIES.has(payload.difficulty)) {
    res.status(400).json({ error: 'invalid_difficulty' });
    return;
  }
  if (
    payload.personality !== undefined &&
    (typeof payload.personality !== 'string' || !PERSONALITIES.has(payload.personality))
  ) {
    res.status(400).json({ error: 'invalid_personality' });
    return;
  }

  const board = sanitizeBoard(payload.board);
  const player = payload.player;
  const difficulty = payload.difficulty as AIDifficulty;
  const personality = payload.personality as
    | 'CAUTIOUS'
    | 'BALANCED'
    | 'AGGRESSIVE'
    | 'MASTER'
    | undefined;
  const options = sanitizeOptions(payload.options);

  const t0 = performance.now();
  const sequences = generateLegalTurnSequences(board, player, dice as number[], !!options.forbidHitAndHideInHome);
  res.setHeader('Cache-Control', 'no-store');
  if (sequences.length === 0) {
    res.status(200).json({ sequence: null, noMoves: true, ms: Math.round(performance.now() - t0) });
    return;
  }

  const sequence = chooseBestMoveSequence(board, player, sequences, difficulty, personality, options);
  res.status(200).json({
    sequence,
    noMoves: false,
    ms: Math.round(performance.now() - t0),
  });
}
