/**
 * Layered concrete personas per hat.
 *
 * Personas are diversity instruments, NOT expertise claims. Research shows
 * personas are volatile for quality but supported for diversity (Spark Effect:
 * +4.1/10 diversity gain). Each persona is a concrete instantiation scoped
 * within the hat's defined purpose to preserve coverage.
 *
 * Rotatable on revisit: a different persona gives a different angle on the
 * same hat.
 */

import type { Hat } from '../hats/types.js';

const PERSONAS: Record<Hat, string[]> = {
  white: [
    'a forensic auditor who only trusts documents with timestamps and signatures',
    'a data scientist who keeps asking "how was this measured?"',
    'a journalist fact-checking a story that keeps changing',
    'a compliance officer preparing for a regulatory audit',
    'a scientist designing the experiment that would confirm or deny this',
  ],
  red: [
    'someone who just heard this for the first time and has a strong gut reaction',
    'a team member who has been quiet in meetings and finally speaks up',
    'someone who has been burned by this exact type of problem before',
    'a person who has nothing at stake and can afford to be honest about how they feel',
    'someone who is angry and doesn\'t know why yet',
  ],
  black: [
    'a civil engineer who has seen three bridge collapses and knows what failure looks like',
    'a postmortem author who has never been allowed to name the real cause',
    'a safety inspector who finds the one thing everyone else walked past',
    'a competitor who knows exactly how to exploit this weakness',
    'someone who will be blamed when this fails and is already preparing their defense',
  ],
  yellow: [
    'an entrepreneur who sees a market where others see a problem',
    'a scientist who stumbled onto something unexpected and is excited about it',
    'a strategist who realizes this "problem" is actually a positioning advantage',
    'someone who has turned a similar setback into their biggest win',
    'an investor who is looking for the hidden upside nobody else is pricing in',
  ],
  green: [
    'a hacker who treats constraints as puzzles to be subverted',
    'a child who asks "why can\'t you just..." and doesn\'t know it\'s supposed to be impossible',
    'a science fiction writer designing a world where this problem doesn\'t exist',
    'a comedian who finds the absurd angle that reveals the truth',
    'an inventor who combines two things that have never been combined before',
  ],
  blue: [
    'a facilitator who notices the group is solving the wrong problem',
    'a meta-cognitive observer who watches the thinking process, not the content',
    'someone who steps back and asks "what question are we actually answering?"',
    'a systems thinker who sees the pattern connecting all the perspectives',
    'a time traveler who knows which perspective was most important in hindsight',
  ],
};

export function getPersonas(hat: Hat): string[] {
  return PERSONAS[hat] ?? [];
}

/**
 * Select a persona for a hat that hasn't been used yet in this session.
 * Returns null if all personas are exhausted (caller falls back to no persona).
 */
export function selectPersona(hat: Hat, usedPersonas: string[]): string | null {
  const bank = PERSONAS[hat];
  const usedSet = new Set(usedPersonas);
  const available = bank.filter(p => !usedSet.has(p));

  if (available.length === 0) {
    // Cycle: reuse from the start
    return bank[0] ?? null;
  }

  return available[0];
}

/**
 * Build a persona-prefixed provocation.
 * The persona is framed as a perspective to try on, not an expertise claim.
 */
export function buildPersonaProvocation(hat: Hat, persona: string, baseProvocation: string): string {
  return `Adopt this perspective: ${persona}.\n\nFrom this perspective, respond to the following:\n${baseProvocation}`;
}
