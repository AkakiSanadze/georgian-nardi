import { describe, expect, it } from 'vitest';
import { initWeights, trainNN } from './trainer';
import { encodeWeightsB64, decodeWeightsB64 } from './nn';

describe('td-lambda trainer', () => {
  it('trains a tiny net for a few games and updates finite weights', () => {
    const start = initWeights(8, 42);
    const before = Float32Array.from(start.w1);
    const result = trainNN({ games: 3, seed: 42, hidden: 8, alpha: 0.01, lambda: 0.7, epsilon: 0.1 });
    expect(result.games).toBe(3);
    expect(result.weights.b1.length).toBe(8);
    expect(Array.from(result.weights.w1).every((v) => Number.isFinite(v))).toBe(true);
    expect(result.weights.w2.length).toBe(8);
    expect(Array.from(before).every((v) => Number.isFinite(v))).toBe(true);
    const fresh = decodeWeightsB64(encodeWeightsB64(initWeights(8, 42)));
    expect(Float32Array.from(result.weights.w1)).not.toEqual(Float32Array.from(fresh.w1));
  });
});
