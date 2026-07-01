import { describe, it, expect } from 'vitest';
import { tokenize, jaccardSimilarity, getSimilarityThreshold, getPushbackTemplate } from './contrast.js';

describe('tokenize', () => {
  it('lowercases and splits on whitespace/punctuation', () => {
    const result = tokenize('Hello, World! This is a Test.', new Set());
    expect(result.has('hello')).toBe(true);
    expect(result.has('world')).toBe(true);
    expect(result.has('test')).toBe(true);
  });

  it('removes stop words', () => {
    const result = tokenize('this is a very important thing', new Set());
    expect(result.has('this')).toBe(false);
    expect(result.has('is')).toBe(false);
    expect(result.has('a')).toBe(false);
    expect(result.has('important')).toBe(true);
    expect(result.has('thing')).toBe(true);
  });

  it('removes domain terms', () => {
    const domainTerms = new Set(['authentication', 'api']);
    const result = tokenize('The authentication API needs better security', domainTerms);
    expect(result.has('authentication')).toBe(false);
    expect(result.has('api')).toBe(false);
    expect(result.has('security')).toBe(true);
  });

  it('returns empty set for all-stop-word input', () => {
    const result = tokenize('the is a an', new Set());
    expect(result.size).toBe(0);
  });

  it('removes contraction fragments created by punctuation splitting', () => {
    const result = tokenize(
      "don't can't shouldn't couldn't wouldn't isn't aren't wasn't hadn't hasn't haven't weren't doesn't didn't won't mustn't shan't",
      new Set(),
    );
    expect([...result]).toEqual([]);
  });
});

describe('jaccardSimilarity', () => {
  it('returns 1 for identical sets', () => {
    const a = new Set(['hello', 'world']);
    expect(jaccardSimilarity(a, a)).toBe(1);
  });

  it('returns 0 for disjoint sets', () => {
    const a = new Set(['hello', 'world']);
    const b = new Set(['foo', 'bar']);
    expect(jaccardSimilarity(a, b)).toBe(0);
  });

  it('returns correct value for partial overlap', () => {
    const a = new Set(['a', 'b', 'c']);
    const b = new Set(['b', 'c', 'd']);
    // intersection: {b, c} = 2, union: {a, b, c, d} = 4
    expect(jaccardSimilarity(a, b)).toBeCloseTo(0.5);
  });

  it('returns 0 for two empty sets', () => {
    expect(jaccardSimilarity(new Set(), new Set())).toBe(0);
  });

  it('returns 0 when one set is empty', () => {
    expect(jaccardSimilarity(new Set(['a']), new Set())).toBe(0);
  });
});

describe('getSimilarityThreshold', () => {
  it('returns 0.50 for White-Black pair', () => {
    expect(getSimilarityThreshold('white', 'black')).toBe(0.50);
    expect(getSimilarityThreshold('black', 'white')).toBe(0.50);
  });

  it('returns 0.50 for Red-Black pair', () => {
    expect(getSimilarityThreshold('red', 'black')).toBe(0.50);
  });

  it('returns 0.35 for White-Red pair', () => {
    expect(getSimilarityThreshold('white', 'red')).toBe(0.35);
  });

  it('returns 0.30 for Green paired with anything', () => {
    expect(getSimilarityThreshold('green', 'white')).toBe(0.30);
    expect(getSimilarityThreshold('green', 'red')).toBe(0.30);
    expect(getSimilarityThreshold('yellow', 'green')).toBe(0.30);
  });

  it('returns 0.40 for unlisted pairs', () => {
    expect(getSimilarityThreshold('yellow', 'red')).toBe(0.40);
    expect(getSimilarityThreshold('blue', 'yellow')).toBe(0.40);
  });
});

describe('getPushbackTemplate', () => {
  it('returns specific template for White-Red', () => {
    const result = getPushbackTemplate('red', 'white');
    expect(result).toContain('feels');
  });

  it('uses a direction-aware template when White overlaps with Red', () => {
    const result = getPushbackTemplate('white', 'red');
    expect(result).toContain('facts');
    expect(result).not.toContain('emotional response reads like a facts list');
  });

  it('returns specific template for Green-White', () => {
    const result = getPushbackTemplate('green', 'white');
    expect(result).toContain('creative');
  });

  it('uses a direction-aware template when White overlaps with Green', () => {
    const result = getPushbackTemplate('white', 'green');
    expect(result).toContain('white');
    expect(result).not.toContain("That's not creative");
  });

  it('returns generic template for unlisted pairs', () => {
    const result = getPushbackTemplate('yellow', 'blue');
    expect(result).toContain('yellow');
    expect(result).toContain('blue');
  });
});
