import { describe, it, expect } from 'vitest';
import type {
  Hat,
  ProblemCategory,
  SessionStatus,
  HatStatus,
  HatDefinition,
  TensionPair,
  SessionSummary,
  SuccessResponse,
  ErrorResponse,
  ToolResponse,
  ToolInput,
  Session,
} from './types.js';
import { ALL_HATS, ALL_CATEGORIES, isValidHat, isValidAction } from './types.js';

describe('types', () => {
  it('ALL_HATS contains exactly 6 hats', () => {
    expect(ALL_HATS).toEqual(['white', 'red', 'black', 'yellow', 'green', 'blue']);
  });

  it('ALL_CATEGORIES contains exactly 5 categories', () => {
    expect(ALL_CATEGORIES).toEqual(['risk', 'creative', 'analytical', 'interpersonal', 'default']);
  });

  it('isValidHat accepts valid hats', () => {
    expect(isValidHat('white')).toBe(true);
    expect(isValidHat('red')).toBe(true);
    expect(isValidHat('blue')).toBe(true);
  });

  it('isValidHat rejects invalid strings', () => {
    expect(isValidHat('purple')).toBe(false);
    expect(isValidHat('')).toBe(false);
    expect(isValidHat('WHITE')).toBe(false);
  });

  it('isValidAction accepts valid actions', () => {
    expect(isValidAction('start')).toBe(true);
    expect(isValidAction('think')).toBe(true);
    expect(isValidAction('revisit')).toBe(true);
    expect(isValidAction('synthesize')).toBe(true);
    expect(isValidAction('complete')).toBe(true);
  });

  it('isValidAction rejects invalid strings', () => {
    expect(isValidAction('stop')).toBe(false);
    expect(isValidAction('')).toBe(false);
  });

  it('accepts premortem as a valid action', () => {
    expect(isValidAction('premortem')).toBe(true);
  });
});
