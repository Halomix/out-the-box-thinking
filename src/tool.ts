import type {
  Hat, ToolInput, ToolResponse, SuccessResponse, ErrorResponse,
  HatStatus, SessionSummary, Session,
} from './hats/types.js';
import { ALL_HATS, isValidHat, isValidAction } from './hats/types.js';
import { getHatDefinition } from './hats/definitions.js';
import { categorizeProblem, getHatOrder } from './hats/ordering.js';
import { tokenize, jaccardSimilarity, getSimilarityThreshold, getPushbackTemplate } from './engine/contrast.js';
import { selectProvocation, EXHAUSTION_MESSAGE } from './engine/provocation.js';
import { computeTensions, getSynthesisChallenge } from './engine/tension.js';
import { SessionManager } from './session.js';

const TRANSITION_PROMPT = 'All perspectives explored. Call synthesize to see where they diverge.';

function makeError(code: ErrorResponse['code'], message: string): ErrorResponse {
  return { error: true, code, message };
}

function buildHatProgress(session: Session): Record<string, HatStatus> {
  const progress: Record<string, HatStatus> = {};
  for (const hat of ALL_HATS) {
    if (session.thoughts.has(hat)) {
      progress[hat] = 'completed';
    } else if (session.hatOrder[session.currentHatIndex] === hat && session.status === 'in_progress') {
      progress[hat] = 'in_progress';
    } else {
      progress[hat] = 'pending';
    }
  }
  return progress;
}

function buildSuccessResponse(session: Session, overrides: Partial<SuccessResponse> = {}): SuccessResponse {
  return {
    sessionId: session.id,
    currentHat: session.status === 'in_progress' ? session.hatOrder[session.currentHatIndex] : null,
    hatProgress: buildHatProgress(session),
    challenge: session.activeChallenge,
    pushback: false,
    status: session.status,
    ...overrides,
  };
}

function getDomainTerms(problemStatement: string): Set<string> {
  return tokenize(problemStatement, new Set());
}

function validateNonEmpty(value: string | undefined, fieldName: string): string | ErrorResponse {
  if (!value || value.trim().length === 0) {
    return makeError('INVALID_ACTION', `${fieldName} is required and must be non-empty.`);
  }
  return value.trim();
}

function handleStart(input: ToolInput, sm: SessionManager): ToolResponse {
  const ps = validateNonEmpty(input.problemStatement, 'problemStatement');
  if (typeof ps !== 'string') return ps;

  const category = categorizeProblem(ps);
  const hatOrder = getHatOrder(category);
  const session = sm.create(ps, category, hatOrder);

  const firstHat = hatOrder[0];
  const isFirstPosition = true;
  const provocation = selectProvocation(firstHat, [], firstHat === 'blue' && isFirstPosition);
  session.provocationsUsed.set(firstHat, [provocation]);
  session.activeChallenge = provocation;

  return buildSuccessResponse(session);
}

function handleThink(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const thought = validateNonEmpty(input.thought, 'thought');
  if (typeof thought !== 'string') return thought;

  const session = sm.get(sessionId);
  if (!session) return makeError('SESSION_NOT_FOUND', 'Session not found or expired.');
  if (session.status !== 'in_progress') {
    return makeError('INVALID_ACTION', `Cannot think when status is ${session.status}.`);
  }

  const currentHat = session.hatOrder[session.currentHatIndex];
  const hatDef = getHatDefinition(currentHat);
  const domainTerms = getDomainTerms(session.problemStatement);
  const wordSet = tokenize(thought, domainTerms);

  // Length check — use unique-token set size
  if (wordSet.size < hatDef.minimumTokens) {
    session.activeChallenge = hatDef.lengthPushbackMessage;
    return buildSuccessResponse(session, { pushback: true });
  }

  // Similarity check against completed hats
  for (const [completedHat, completedWords] of session.wordSets) {
    const threshold = getSimilarityThreshold(currentHat, completedHat);
    if (jaccardSimilarity(wordSet, completedWords) > threshold) {
      const template = getPushbackTemplate(currentHat, completedHat);
      const used = session.provocationsUsed.get(currentHat) ?? [];
      const provocation = selectProvocation(currentHat, used, false);
      if (provocation !== EXHAUSTION_MESSAGE) {
        session.provocationsUsed.set(currentHat, [...used, provocation]);
      }
      session.activeChallenge = `${template}\n${provocation}`;
      return buildSuccessResponse(session, { pushback: true });
    }
  }

  // Accepted — store everything
  const thoughts = session.thoughts.get(currentHat) ?? [];
  thoughts.push(thought);
  session.thoughts.set(currentHat, thoughts);
  session.wordSets.set(currentHat, wordSet);

  // Store pairwise similarities
  for (const [completedHat, completedWords] of session.wordSets) {
    if (completedHat === currentHat) continue;
    const key = [currentHat, completedHat].sort().join(':');
    const sim = jaccardSimilarity(wordSet, completedWords);
    session.similarities.set(key, sim);
  }

  // Advance
  session.currentHatIndex++;
  if (session.currentHatIndex >= session.hatOrder.length) {
    session.status = 'ready_to_synthesize';
    session.activeChallenge = TRANSITION_PROMPT;
    return buildSuccessResponse(session);
  }

  // Set up next hat
  const nextHat = session.hatOrder[session.currentHatIndex];
  const provocation = selectProvocation(nextHat, [], false);
  const used = session.provocationsUsed.get(nextHat) ?? [];
  session.provocationsUsed.set(nextHat, [...used, provocation]);
  session.activeChallenge = provocation;

  return buildSuccessResponse(session);
}

function handleRevisit(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const hatStr = validateNonEmpty(input.hat, 'hat');
  if (typeof hatStr !== 'string') return hatStr;
  const newInsight = validateNonEmpty(input.newInsight, 'newInsight');
  if (typeof newInsight !== 'string') return newInsight;

  if (!isValidHat(hatStr)) {
    return makeError('INVALID_HAT', `Unknown hat: ${hatStr}.`);
  }
  const hat: Hat = hatStr;

  const session = sm.get(sessionId);
  if (!session) return makeError('SESSION_NOT_FOUND', 'Session not found or expired.');

  if (session.status === 'synthesizing' || session.status === 'complete') {
    return makeError('INVALID_ACTION', `Cannot revisit when status is ${session.status}.`);
  }

  if (!session.thoughts.has(hat)) {
    return makeError('INVALID_HAT', `Hat ${hat} has not been completed yet.`);
  }

  // Append insight
  const thoughts = session.thoughts.get(hat)!;
  thoughts.push(newInsight);

  // Recompute word set as union of all thoughts for this hat
  const domainTerms = getDomainTerms(session.problemStatement);
  const combinedWords = new Set<string>();
  for (const t of thoughts) {
    for (const w of tokenize(t, domainTerms)) {
      combinedWords.add(w);
    }
  }
  session.wordSets.set(hat, combinedWords);

  // Recompute similarities involving this hat
  for (const [otherHat, otherWords] of session.wordSets) {
    if (otherHat === hat) continue;
    const key = [hat, otherHat].sort().join(':');
    session.similarities.set(key, jaccardSimilarity(combinedWords, otherWords));
  }

  // Replay activeChallenge — do NOT generate a new one
  return buildSuccessResponse(session);
}

function handleSynthesize(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;

  const session = sm.get(sessionId);
  if (!session) return makeError('SESSION_NOT_FOUND', 'Session not found or expired.');

  if (session.status !== 'ready_to_synthesize') {
    return makeError('INVALID_ACTION', `Cannot synthesize when status is ${session.status}.`);
  }

  const tensions = computeTensions(session.similarities);
  session.tensions = tensions;
  session.status = 'synthesizing';

  const challenge = getSynthesisChallenge(tensions);
  session.activeChallenge = challenge;

  return buildSuccessResponse(session, { tensions, challenge });
}

function handleComplete(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const synthesis = validateNonEmpty(input.synthesis, 'synthesis');
  if (typeof synthesis !== 'string') return synthesis;

  const session = sm.get(sessionId);
  if (!session) return makeError('SESSION_NOT_FOUND', 'Session not found or expired.');

  if (session.status !== 'synthesizing') {
    return makeError('INVALID_ACTION', `Cannot complete when status is ${session.status}.`);
  }

  session.synthesis = synthesis;
  session.status = 'complete';
  session.activeChallenge = null;

  const thoughtsRecord: Record<string, string[]> = {};
  const provsRecord: Record<string, string[]> = {};
  for (const hat of ALL_HATS) {
    thoughtsRecord[hat] = session.thoughts.get(hat) ?? [];
    provsRecord[hat] = session.provocationsUsed.get(hat) ?? [];
  }

  const summary: SessionSummary = {
    problemStatement: session.problemStatement,
    problemCategory: session.problemCategory,
    hatOrder: session.hatOrder,
    thoughts: thoughtsRecord,
    provocationsUsed: provsRecord,
    tensions: session.tensions,
    synthesis,
  };

  return buildSuccessResponse(session, { summary, challenge: null });
}

export function handleToolCall(input: ToolInput, sm: SessionManager): ToolResponse {
  if (!input.action || !isValidAction(input.action)) {
    return makeError('INVALID_ACTION', `Invalid or missing action: ${input.action}.`);
  }

  switch (input.action) {
    case 'start': return handleStart(input, sm);
    case 'think': return handleThink(input, sm);
    case 'revisit': return handleRevisit(input, sm);
    case 'synthesize': return handleSynthesize(input, sm);
    case 'complete': return handleComplete(input, sm);
  }
}
