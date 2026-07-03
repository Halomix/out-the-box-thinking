import { describe, it, expect } from 'vitest';
import { selectStimulus, oneHopPrompt, buildStimulusProvocation, STIMULUS_COUNT, STIMULUS_BANK } from './stimulus.js';

describe('stimulus module', () => {
  it('has a substantial bank of stimuli', () => {
    expect(STIMULUS_COUNT).toBeGreaterThanOrEqual(100);
  });

  it('has unique trimmed stimuli', () => {
    const trimmed = STIMULUS_BANK.map(s => s.trim());
    expect(trimmed).toEqual(STIMULUS_BANK);
    expect(new Set(trimmed).size).toBe(trimmed.length);
  });

  it('selectStimulus returns a string from the bank', () => {
    const stimulus = selectStimulus([]);
    expect(typeof stimulus).toBe('string');
    expect(stimulus.length).toBeGreaterThan(0);
  });

  it('selectStimulus does not repeat previously used stimuli', () => {
    const used: string[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const s = selectStimulus(used);
      expect(seen.has(s)).toBe(false);
      seen.add(s);
      used.push(s);
    }
  });

  it('selectStimulus still returns when all stimuli are used', () => {
    // Use all stimuli — should not throw, should return a string
    const allUsed = [...STIMULUS_BANK];
    const result = selectStimulus(allUsed);
    expect(typeof result).toBe('string');
    expect(result.length).toBeGreaterThan(0);
  });

  it('oneHopPrompt returns a string mentioning the stimulus', () => {
    const prompt = oneHopPrompt('lighthouse');
    expect(typeof prompt).toBe('string');
    expect(prompt.toLowerCase()).toContain('lighthouse');
  });

  it('buildStimulusProvocation returns stimulus and provocation', () => {
    const result = buildStimulusProvocation([], false);
    expect(result.stimulus).toBeDefined();
    expect(result.provocation).toBeDefined();
    expect(result.provocation.length).toBeGreaterThan(20);
  });

  it('buildStimulusProvocation with oneHop produces attribute-focused prompt', () => {
    const result = buildStimulusProvocation([], true);
    expect(result.stimulus).toBeDefined();
    expect(result.provocation).toContain(result.stimulus);
    // One-hop prompts ask about a property/mechanism/purpose rather than the object itself
    expect(
      result.provocation.toLowerCase().match(/attribute|property|function|mechanism|core|solution|solve/)
    ).not.toBeNull();
  });

  it('offers the stimulus as optional inspiration, never a forced connection', () => {
    const direct = buildStimulusProvocation([], false);
    const oneHop = buildStimulusProvocation([], true);
    for (const result of [direct, oneHop]) {
      expect(result.provocation.toLowerCase()).toContain('optional');
      expect(result.provocation.toLowerCase()).toContain('ignore it');
    }
  });
});
