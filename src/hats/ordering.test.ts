import { describe, it, expect } from 'vitest';
import { categorizeProblem, getHatOrder } from './ordering.js';

describe('categorizeProblem', () => {
  it('detects risk category', () => {
    expect(categorizeProblem('How do we handle the security vulnerability?')).toBe('risk');
  });

  it('detects creative category', () => {
    expect(categorizeProblem('Let\'s brainstorm new ideas for the design')).toBe('creative');
  });

  it('detects analytical category', () => {
    expect(categorizeProblem('We need to optimize the database performance')).toBe('analytical');
  });

  it('detects interpersonal category', () => {
    expect(categorizeProblem('The team has a conflict about adoption')).toBe('interpersonal');
  });

  it('falls through to default when no keywords match', () => {
    expect(categorizeProblem('What should we do about lunch?')).toBe('default');
  });

  it('is case-insensitive', () => {
    expect(categorizeProblem('RISK of FAILURE is high')).toBe('risk');
  });

  it('highest keyword count wins', () => {
    expect(categorizeProblem('analyze and optimize the performance data')).toBe('analytical');
  });

  it('counts repeated keyword matches, not only unique keyword presence', () => {
    expect(categorizeProblem('risk risk risk design')).toBe('risk');
  });

  it('ties fall through to default', () => {
    expect(categorizeProblem('risk and design')).toBe('default');
  });

  it('matches plural and inflected forms via lightweight stemming', () => {
    expect(categorizeProblem('These risks keep failing during rollout')).toBe('risk');
    expect(categorizeProblem('We optimized and are optimizing the pipeline')).toBe('analytical');
  });

  it('does not count unrelated words that merely share a prefix with a keyword', () => {
    expect(categorizeProblem('Plan the November rollout with bread and creatures')).toBe('default');
  });

  it('matches inflected forms shorter than the keyword', () => {
    expect(categorizeProblem('The vulnerable endpoint must stay compliant')).toBe('risk');
  });
});

describe('getHatOrder', () => {
  it('returns correct order for risk', () => {
    expect(getHatOrder('risk')).toEqual(['black', 'white', 'red', 'yellow', 'green', 'blue']);
  });

  it('returns correct order for creative', () => {
    expect(getHatOrder('creative')).toEqual(['green', 'red', 'yellow', 'white', 'black', 'blue']);
  });

  it('returns correct order for analytical', () => {
    expect(getHatOrder('analytical')).toEqual(['white', 'black', 'red', 'green', 'yellow', 'blue']);
  });

  it('returns correct order for interpersonal', () => {
    expect(getHatOrder('interpersonal')).toEqual(['red', 'white', 'black', 'yellow', 'green', 'blue']);
  });

  it('returns correct order for default', () => {
    expect(getHatOrder('default')).toEqual(['blue', 'white', 'red', 'green', 'black', 'yellow']);
  });

  it('every order contains all 6 hats exactly once', () => {
    const categories = ['risk', 'creative', 'analytical', 'interpersonal', 'default'] as const;
    for (const cat of categories) {
      const order = getHatOrder(cat);
      expect(order.length).toBe(6);
      expect(new Set(order).size).toBe(6);
    }
  });
});
