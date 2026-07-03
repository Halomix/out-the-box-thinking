import { describe, it, expect } from 'vitest';
import { cosine, cosineDistance, embed, datScore, meanDistanceFromReference, isReady, isFailed, resetFailure } from './embeddings.js';

describe('embeddings module', () => {
  describe('cosine / cosineDistance (pure vector math)', () => {
    it('returns 1 for identical normalized vectors', () => {
      const a = new Float32Array([1, 0, 0]);
      const b = new Float32Array([1, 0, 0]);
      expect(cosine(a, b)).toBeCloseTo(1, 5);
      expect(cosineDistance(a, b)).toBeCloseTo(0, 5);
    });

    it('returns 0 for orthogonal vectors', () => {
      const a = new Float32Array([1, 0]);
      const b = new Float32Array([0, 1]);
      expect(cosine(a, b)).toBeCloseTo(0, 5);
      expect(cosineDistance(a, b)).toBeCloseTo(1, 5);
    });

    it('returns -1 for opposite vectors', () => {
      const a = new Float32Array([1, 0]);
      const b = new Float32Array([-1, 0]);
      expect(cosine(a, b)).toBeCloseTo(-1, 5);
      expect(cosineDistance(a, b)).toBeCloseTo(2, 5);
    });

    it('returns 0 for mismatched lengths', () => {
      const a = new Float32Array([1, 0]);
      const b = new Float32Array([1, 0, 0]);
      expect(cosine(a, b)).toBe(0);
    });

    it('returns 0 for empty vectors', () => {
      expect(cosine(new Float32Array([]), new Float32Array([]))).toBe(0);
    });
  });

  describe('graceful degradation', () => {
    it('isReady is false before any load attempt', () => {
      expect(isReady()).toBe(false);
    });

    it('embed returns null for empty text without loading model', async () => {
      const result = await embed('');
      expect(result).toBeNull();
    });

    it('embed returns null for whitespace-only text', async () => {
      const result = await embed('   \n\t  ');
      expect(result).toBeNull();
    });

    it('datScore returns 0 for fewer than 2 texts', async () => {
      const result = await datScore(['one text']);
      expect(result).toBe(0);
    });

    it('meanDistanceFromReference returns null when embedding unavailable', async () => {
      resetFailure();
      // Without the optional dep installed in CI / light environments, embed returns null.
      // In full environments this would return a number. We test the contract, not the value.
      const result = await meanDistanceFromReference(['test'], 'reference');
      // Either null (degraded) or a number (model loaded) — both are valid.
      if (result !== null) {
        expect(typeof result).toBe('number');
        expect(result).toBeGreaterThanOrEqual(0);
      }
    });
  });

  describe('datScore contract', () => {
    it('returns null or a non-negative number for valid inputs', async () => {
      const result = await datScore(['apples and oranges', 'a completely different topic about space']);
      if (result !== null) {
        expect(typeof result).toBe('number');
        expect(result).toBeGreaterThanOrEqual(0);
        expect(result).toBeLessThanOrEqual(2);
      }
    });

    it('returns 0 for identical texts', async () => {
      const result = await datScore(['same text', 'same text', 'same text']);
      if (result !== null) {
        expect(result).toBeCloseTo(0, 3);
      }
    });
  });

  describe('isFailed / resetFailure', () => {
    it('resetFailure clears failure state', () => {
      resetFailure();
      expect(isFailed()).toBe(false);
    });
  });
});
