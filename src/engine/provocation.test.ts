import { describe, it, expect } from 'vitest';
import { selectProvocation, EXHAUSTION_MESSAGE } from './provocation.js';
import { getHatDefinition } from '../hats/definitions.js';

describe('selectProvocation', () => {
  it('returns a provocation from the hat bank', () => {
    const result = selectProvocation('white', [], false);
    const def = getHatDefinition('white');
    expect(def.provocations).toContain(result);
  });

  it('does not return a previously used provocation', () => {
    const def = getHatDefinition('white');
    const used = def.provocations.slice(0, 5);
    const result = selectProvocation('white', used, false);
    expect(used).not.toContain(result);
    expect(def.provocations).toContain(result);
  });

  it('returns exhaustion message when all provocations are used', () => {
    const def = getHatDefinition('white');
    const allUsed = [...def.provocations];
    const result = selectProvocation('white', allUsed, false);
    expect(result).toBe(EXHAUSTION_MESSAGE);
  });

  it('selects from framing provocations for blue at first position', () => {
    const def = getHatDefinition('blue');
    const result = selectProvocation('blue', [], true);
    expect(def.framingProvocations!).toContain(result);
  });

  it('selects from standard provocations for blue at non-first position', () => {
    const def = getHatDefinition('blue');
    const result = selectProvocation('blue', [], false);
    expect(def.provocations).toContain(result);
  });

  it('handles exhaustion of framing provocations for blue', () => {
    const def = getHatDefinition('blue');
    const allUsed = [...def.framingProvocations!];
    const result = selectProvocation('blue', allUsed, true);
    expect(result).toBe(EXHAUSTION_MESSAGE);
  });

  it('non-blue hats ignore isFirstPosition', () => {
    const def = getHatDefinition('red');
    const result = selectProvocation('red', [], true);
    expect(def.provocations).toContain(result);
  });

  it('is deterministic given the same used-provocations state', () => {
    const def = getHatDefinition('white');
    const first = selectProvocation('white', [], false);
    const second = selectProvocation('white', [], false);
    expect(first).toBe(second);
    expect(first).toBe(def.provocations[0]);
  });
});
