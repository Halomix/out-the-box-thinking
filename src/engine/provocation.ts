import type { Hat } from '../hats/types.js';
import { getHatDefinition } from '../hats/definitions.js';

export const EXHAUSTION_MESSAGE = "You've heard every prompt I have for this perspective. Try approaching it from a completely different angle than anything you've said so far.";

export function selectProvocation(hat: Hat, usedProvocations: string[], isFirstPosition: boolean): string {
  const def = getHatDefinition(hat);

  const bank = (hat === 'blue' && isFirstPosition && def.framingProvocations)
    ? def.framingProvocations
    : def.provocations;

  const usedSet = new Set(usedProvocations);
  const available = bank.filter(p => !usedSet.has(p));

  if (available.length === 0) {
    return EXHAUSTION_MESSAGE;
  }

  const index = Math.floor(Math.random() * available.length);
  return available[index];
}
