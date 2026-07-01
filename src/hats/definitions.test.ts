import { describe, it, expect } from 'vitest';
import { getHatDefinition, getHatDefinitions } from './definitions.js';
import { ALL_HATS } from './types.js';
import type { Hat } from './types.js';

describe('hat definitions', () => {
  it('provides a definition for every hat', () => {
    const definitions = getHatDefinitions();
    for (const hat of ALL_HATS) {
      expect(definitions.has(hat)).toBe(true);
    }
  });

  it('each hat has at least 8 provocations', () => {
    for (const hat of ALL_HATS) {
      const def = getHatDefinition(hat);
      expect(def.provocations.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('blue hat has framing provocations', () => {
    const blue = getHatDefinition('blue');
    expect(blue.framingProvocations).toBeDefined();
    expect(blue.framingProvocations!.length).toBeGreaterThanOrEqual(8);
  });

  it('non-blue hats do not have framing provocations', () => {
    const nonBlue: Hat[] = ['white', 'red', 'black', 'yellow', 'green'];
    for (const hat of nonBlue) {
      const def = getHatDefinition(hat);
      expect(def.framingProvocations).toBeUndefined();
    }
  });

  it('no duplicate provocations within a hat', () => {
    for (const hat of ALL_HATS) {
      const def = getHatDefinition(hat);
      const unique = new Set(def.provocations);
      expect(unique.size).toBe(def.provocations.length);
      if (def.framingProvocations) {
        const uniqueFraming = new Set(def.framingProvocations);
        expect(uniqueFraming.size).toBe(def.framingProvocations.length);
      }
    }
  });

  it('red hat has minimum 5 tokens', () => {
    expect(getHatDefinition('red').minimumTokens).toBe(5);
  });

  it('blue hat has minimum 10 tokens', () => {
    expect(getHatDefinition('blue').minimumTokens).toBe(10);
  });

  it('white, black, yellow, green have minimum 20 tokens', () => {
    for (const hat of ['white', 'black', 'yellow', 'green'] as Hat[]) {
      expect(getHatDefinition(hat).minimumTokens).toBe(20);
    }
  });

  it('every hat has a non-empty lengthPushbackMessage', () => {
    for (const hat of ALL_HATS) {
      expect(getHatDefinition(hat).lengthPushbackMessage.length).toBeGreaterThan(0);
    }
  });

  it('red hat has a distinct length pushback message', () => {
    const red = getHatDefinition('red');
    const white = getHatDefinition('white');
    expect(red.lengthPushbackMessage).not.toBe(white.lengthPushbackMessage);
  });

  it('getHatDefinitions returns a defensive copy, not the internal singleton', () => {
    const definitions = getHatDefinitions();
    definitions.delete('white');
    expect(getHatDefinitions().has('white')).toBe(true);
    expect(() => getHatDefinition('white')).not.toThrow();
  });

  it('getHatDefinitions copy is deep enough that mutating a provocations array does not leak', () => {
    const originalLength = getHatDefinition('white').provocations.length;
    const definitions = getHatDefinitions();
    definitions.get('white')!.provocations.push('mutated');
    expect(getHatDefinition('white').provocations.length).toBe(originalLength);
  });
});
