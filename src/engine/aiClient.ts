import { chooseBestMoveSequence } from './ai';
import type { AIMoveOptions } from './ai';
import { generateLegalTurnSequences } from './rules';
import { AIDifficulty, BoardState, MoveSequence, Player } from './types';

export interface AIRequest {
  board: BoardState;
  player: Player;
  dice: number[];
  difficulty: AIDifficulty;
  personality?: 'CAUTIOUS' | 'BALANCED' | 'AGGRESSIVE' | 'MASTER';
  options?: AIMoveOptions;
}

export interface AIResponse {
  sequence: MoveSequence | null;
  noMoves: boolean;
  ms: number;
}

export interface WorkerLike {
  postMessage(message: unknown): void;
  terminate(): void;
  onmessage: ((event: MessageEvent) => void) | null;
  onerror?: ((event: unknown) => void) | null;
}

let worker: WorkerLike | null | undefined;
let workerFactory: (() => WorkerLike) | null = null;
let nextId = 1;
const pending = new Map<number, { req: AIRequest; resolve: (r: AIResponse) => void }>();

export const __setWorkerFactoryForTests = (factory: (() => WorkerLike) | null): void => {
  workerFactory = factory;
  worker = undefined;
};

const runSync = (req: AIRequest): AIResponse => {
  const options = req.options ?? {};
  const t0 = performance.now();
  const sequences = generateLegalTurnSequences(
    req.board,
    req.player,
    req.dice,
    !!options.forbidHitAndHideInHome
  );
  if (sequences.length === 0) {
    return { sequence: null, noMoves: true, ms: performance.now() - t0 };
  }
  const sequence = chooseBestMoveSequence(
    req.board,
    req.player,
    sequences,
    req.difficulty,
    req.personality,
    options
  );
  return { sequence, noMoves: false, ms: performance.now() - t0 };
};

const failAllPending = () => {
  for (const [id, entry] of pending) {
    pending.delete(id);
    entry.resolve(runSync(entry.req));
  }
};

const createWorker = (): WorkerLike | null => {
  try {
    let w: WorkerLike;
    if (workerFactory) {
      w = workerFactory();
    } else if (typeof Worker === 'undefined') {
      return null;
    } else {
      w = new Worker(new URL('./ai.worker.ts', import.meta.url), {
        type: 'module',
      }) as unknown as WorkerLike;
    }
    w.onmessage = (event: MessageEvent) => {
      const data = event.data as AIResponse & { id: number };
      const entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      entry.resolve({ sequence: data.sequence, noMoves: data.noMoves, ms: data.ms });
    };
    w.onerror = () => {
      worker = null;
      failAllPending();
    };
    return w;
  } catch {
    return null;
  }
};

const getWorker = (): WorkerLike | null => {
  if (worker === undefined) worker = createWorker();
  return worker;
};

/**
 * Production build: AI runs server-side on Vercel (api/ai-move.ts), so the player's
 * machine does no AI search work. Local worker/sync stays as a fallback for dev,
 * tests and the rare case where the API is unreachable.
 */
const requestServerAIMove = async (req: AIRequest): Promise<AIResponse> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch('/api/ai-move', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`AI API HTTP ${res.status}`);
    const data = (await res.json()) as Partial<AIResponse>;
    if (!data || typeof data.noMoves !== 'boolean' || !('sequence' in data)) {
      throw new Error('AI API returned an invalid response');
    }
    return {
      sequence: data.sequence ?? null,
      noMoves: data.noMoves,
      ms: typeof data.ms === 'number' ? data.ms : 0,
    };
  } finally {
    clearTimeout(timer);
  }
};

const requestLocalAIMove = (req: AIRequest): Promise<AIResponse> => {
  const w = getWorker();
  if (!w) return Promise.resolve(runSync(req));
  return new Promise((resolve) => {
    const id = nextId++;
    pending.set(id, { req, resolve });
    w.postMessage({ id, ...req });
  });
};

export const requestAIMove = (req: AIRequest): Promise<AIResponse> => {
  if (import.meta.env?.PROD && typeof fetch === 'function') {
    return requestServerAIMove(req).catch((err) => {
      console.warn('Server AI unavailable, using local engine fallback:', err);
      return requestLocalAIMove(req);
    });
  }
  return requestLocalAIMove(req);
};