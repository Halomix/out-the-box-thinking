import { describe, it, expect } from 'vitest';
import { computeTensions, getSynthesisChallenge } from './tension.js';

describe('computeTensions', () => {
  it('returns top 3 most divergent pairs', () => {
    const similarities = new Map<string, number>([
      ['white:red', 0.10],
      ['white:black', 0.45],
      ['white:yellow', 0.30],
      ['white:green', 0.05],
      ['white:blue', 0.25],
      ['red:black', 0.40],
      ['red:yellow', 0.35],
      ['red:green', 0.15],
      ['red:blue', 0.20],
      ['black:yellow', 0.50],
      ['black:green', 0.08],
      ['black:blue', 0.38],
      ['yellow:green', 0.22],
      ['yellow:blue', 0.42],
      ['green:blue', 0.12],
    ]);

    const tensions = computeTensions(similarities);
    expect(tensions.length).toBe(3);
    // Most divergent = lowest similarity
    expect(tensions[0].similarity).toBeLessThanOrEqual(tensions[1].similarity);
    expect(tensions[1].similarity).toBeLessThanOrEqual(tensions[2].similarity);
    expect(tensions[0].similarity).toBe(0.05); // white:green
  });

  it('returns fewer than 3 if fewer pairs exist', () => {
    const similarities = new Map<string, number>([
      ['white:red', 0.20],
    ]);
    const tensions = computeTensions(similarities);
    expect(tensions.length).toBe(1);
  });

  it('each tension has a non-empty challenge string', () => {
    const similarities = new Map<string, number>([
      ['white:red', 0.10],
      ['white:black', 0.45],
      ['red:black', 0.30],
    ]);
    const tensions = computeTensions(similarities);
    for (const t of tensions) {
      expect(t.challenge.length).toBeGreaterThan(0);
      expect(t.challenge).toContain(t.hatA);
      expect(t.challenge).toContain(t.hatB);
    }
  });
});

describe('getSynthesisChallenge', () => {
  it('returns a challenge that references the tension pairs', () => {
    const tensions = [
      { hatA: 'white' as const, hatB: 'green' as const, similarity: 0.05, challenge: 'test' },
      { hatA: 'red' as const, hatB: 'black' as const, similarity: 0.10, challenge: 'test' },
    ];
    const result = getSynthesisChallenge(tensions);
    expect(result.length).toBeGreaterThan(0);
  });

  it('returns empty string for no tensions', () => {
    expect(getSynthesisChallenge([])).toBe('');
  });
});
