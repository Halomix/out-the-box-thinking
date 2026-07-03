import { describe, it, expect } from 'vitest';
import { getPersonas, selectPersona, buildPersonaProvocation } from './personas.js';
import type { Hat } from '../hats/types.js';

describe('personas module', () => {
  const ALL_HATS: Hat[] = ['white', 'red', 'black', 'yellow', 'green', 'blue'];

  it('provides personas for every hat', () => {
    for (const hat of ALL_HATS) {
      const personas = getPersonas(hat);
      expect(personas.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('selectPersona returns a string from the bank', () => {
    const persona = selectPersona('black', []);
    expect(typeof persona).toBe('string');
    expect(getPersonas('black')).toContain(persona);
  });

  it('selectPersona does not repeat previously used personas', () => {
    const bank = getPersonas('white');
    const used: string[] = [];
    for (let i = 0; i < bank.length; i++) {
      const p = selectPersona('white', used);
      expect(p).not.toBeNull();
      expect(used).not.toContain(p);
      used.push(p!);
    }
  });

  it('selectPersona cycles when all are used', () => {
    const bank = getPersonas('green');
    const allUsed = [...bank];
    const result = selectPersona('green', allUsed);
    expect(result).not.toBeNull();
    expect(bank).toContain(result);
  });

  it('buildPersonaProvocation prepends persona to provocation', () => {
    const result = buildPersonaProvocation('black', 'a safety inspector', 'What could go wrong?');
    expect(result).toContain('safety inspector');
    expect(result).toContain('What could go wrong?');
    expect(result).toContain('Adopt this perspective');
  });

  it('personas are concrete, not generic', () => {
    for (const hat of ALL_HATS) {
      const personas = getPersonas(hat);
      for (const p of personas) {
        // Each persona should contain specific details, not just a generic role
        expect(p.length).toBeGreaterThan(20);
      }
    }
  });
});
