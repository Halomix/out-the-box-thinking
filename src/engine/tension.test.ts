import { describe, it, expect } from 'vitest';
import { computeTensions, getSynthesisChallenge } from './tension.js';

describe('computeTensions', () => {
  it('returns the two canonical oppositions: black↔yellow and green↔white', () => {
    const tensions = computeTensions(new Map());
    expect(tensions.length).toBe(2);
    const pairs = tensions.map(t => [t.hatA, t.hatB].sort().join(':'));
    expect(pairs).toContain('black:yellow');
    expect(pairs).toContain('green:white');
  });

  it('fills in measured similarity when available, 0 otherwise', () => {
    const similarities = new Map<string, number>([
      ['black:yellow', 0.22],
    ]);
    const tensions = computeTensions(similarities);
    const blackYellow = tensions.find(t => [t.hatA, t.hatB].sort().join(':') === 'black:yellow')!;
    const greenWhite = tensions.find(t => [t.hatA, t.hatB].sort().join(':') === 'green:white')!;
    expect(blackYellow.similarity).toBe(0.22);
    expect(greenWhite.similarity).toBe(0);
  });

  it('each tension has a concrete integration challenge', () => {
    const tensions = computeTensions(new Map());
    for (const t of tensions) {
      expect(t.challenge.length).toBeGreaterThan(0);
    }
    const blackYellow = tensions.find(t => t.hatA === 'black')!;
    expect(blackYellow.challenge).toContain('risk');
    const greenWhite = tensions.find(t => t.hatA === 'green')!;
    expect(greenWhite.challenge).toContain('fact');
  });
});

describe('getSynthesisChallenge', () => {
  const problem = 'How do we reduce checkout abandonment?';

  it('anchors the synthesis to the original problem', () => {
    const result = getSynthesisChallenge(computeTensions(new Map()), problem);
    expect(result).toContain(problem);
  });

  it('demands a concrete, actionable recommendation', () => {
    const result = getSynthesisChallenge(computeTensions(new Map()), problem);
    expect(result.toLowerCase()).toContain('recommendation');
    expect(result.toLowerCase()).toContain('act on');
  });

  it('includes the tension challenges', () => {
    const tensions = computeTensions(new Map());
    const result = getSynthesisChallenge(tensions, problem);
    for (const t of tensions) {
      expect(result).toContain(t.challenge);
    }
  });

  it('instructs the caller to run a premortem on the draft', () => {
    const result = getSynthesisChallenge(computeTensions(new Map()), problem);
    expect(result).toContain('premortem');
  });

  it('requires stating key assumptions', () => {
    const result = getSynthesisChallenge(computeTensions(new Map()), problem);
    expect(result.toLowerCase()).toContain('assumption');
  });

  it('still produces a usable convergence prompt with no tensions', () => {
    const result = getSynthesisChallenge([], problem);
    expect(result).toContain(problem);
    expect(result.toLowerCase()).toContain('recommendation');
  });
});
