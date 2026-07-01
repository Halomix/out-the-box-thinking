import type {
  Hat, ToolInput, ToolResponse, SuccessResponse, ErrorResponse,
  HatStatus, SessionSummary, Session, VisualState, Claim, HatDefinition,
} from './hats/types.js';
import { ALL_HATS, isValidHat, isValidAction, isValidClaimStatus, isValidClaimConfidence, EVIDENCE_REQUIRED_STATUSES, METHOD_REQUIRED_STATUSES, VERIFIED_STATUSES } from './hats/types.js';
import { getHatDefinition } from './hats/definitions.js';
import { categorizeProblem, getHatOrder } from './hats/ordering.js';
import { filteredTokens, tokenize, jaccardSimilarity, getSimilarityThreshold, getPushbackTemplate } from './engine/contrast.js';
import { selectProvocation, EXHAUSTION_MESSAGE } from './engine/provocation.js';
import { computeTensions, getSynthesisChallenge } from './engine/tension.js';
import { SessionManager } from './session.js';

const TRANSITION_PROMPT = 'All perspectives explored. Call synthesize to see where they diverge.';
const PREMORTEM_MINIMUM_TOKENS = 20;
const CLAIM_DECOMPOSITION_PROMPT = 'Now submit your final synthesis along with a list of atomic claims. Each claim requires: claim (text), sourceHat, falsifiable (boolean), and status (one of: unchecked, needs_evidence, externally_sourced, experimentally_checked, mathematically_verified, falsified). Include evidence (required for externally_sourced, experimentally_checked, mathematically_verified, falsified) and method (required for experimentally_checked, mathematically_verified, falsified). Optional: confidence (low, medium, high; defaults to low).';

const HAT_LABELS: Record<Hat, string> = {
  white: 'White',
  red: 'Red',
  black: 'Black',
  yellow: 'Yellow',
  green: 'Green',
  blue: 'Blue',
};

function makeError(code: ErrorResponse['code'], message: string): ErrorResponse {
  return { error: true, code, message };
}

function buildHatProgress(session: Session): Record<Hat, HatStatus> {
  const progress = {} as Record<Hat, HatStatus>;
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

function formatHatName(hat: Hat): string {
  return `${HAT_LABELS[hat]} Hat — ${getHatDefinition(hat).name}`;
}

function buildVisualState(session: Session, response: Omit<SuccessResponse, 'visual' | 'display'>): VisualState {
  const totalSteps = session.hatOrder.length;
  const step = response.currentHat ? session.currentHatIndex + 1 : totalSteps;
  const progressLine = session.hatOrder
    .map((hat) => {
      const status = response.hatProgress[hat];
      const marker = status === 'completed' ? '✓' : status === 'in_progress' ? '◉' : '○';
      return `${HAT_LABELS[hat]} ${marker}`;
    })
    .join(' ');

  const currentHatName = response.currentHat ? formatHatName(response.currentHat) : null;
  let statusLine: string;
  if (response.status === 'complete') {
    statusLine = 'Complete: Final synthesis captured';
  } else if (response.status === 'synthesizing') {
    statusLine = 'Synthesizing: integrate the strongest tensions';
  } else if (response.status === 'premortem') {
    statusLine = 'Pre-mortem complete: now decompose your claims';
  } else if (response.pushback && response.status === 'ready_to_synthesize') {
    statusLine = `Pushback on revisit: insight rejected — all ${totalSteps} hats remain complete`;
  } else if (response.status === 'ready_to_synthesize') {
    statusLine = `Ready to synthesize: all ${totalSteps} hats complete`;
  } else if (response.pushback && currentHatName) {
    statusLine = `Pushback on Hat ${step}/${totalSteps}: ${currentHatName}`;
  } else if (currentHatName) {
    statusLine = `Hat ${step}/${totalSteps}: ${currentHatName}`;
  } else {
    statusLine = `Status: ${response.status}`;
  }

  const challengeLine = response.challenge ? `Challenge: ${response.challenge}` : 'Challenge: None';
  const tensionsLine = response.tensions && response.tensions.length > 0
    ? `Tensions: ${response.tensions.map(t => `${HAT_LABELS[t.hatA]} ↔ ${HAT_LABELS[t.hatB]}`).join(', ')}`
    : undefined;
  const summaryLine = response.summary ? 'Final synthesis captured in session summary.' : undefined;

  return {
    title: 'Out-of-the-Box Thinking',
    step,
    totalSteps,
    currentHat: response.currentHat,
    currentHatName,
    statusLine,
    progressLine,
    challengeLine,
    tensionsLine,
    summaryLine,
  };
}

function buildDisplay(visual: VisualState): string {
  return [
    visual.title,
    visual.statusLine,
    visual.progressLine,
    visual.challengeLine,
    visual.tensionsLine,
    visual.summaryLine,
  ].filter(Boolean).join('\n');
}

function buildSuccessResponse(session: Session, overrides: Partial<SuccessResponse> = {}): SuccessResponse {
  const response: Omit<SuccessResponse, 'visual' | 'display'> = {
    sessionId: session.id,
    currentHat: session.status === 'in_progress' ? session.hatOrder[session.currentHatIndex] : null,
    hatProgress: buildHatProgress(session),
    challenge: session.activeChallenge,
    pushback: false,
    status: session.status,
    ...overrides,
  };
  const visual = buildVisualState(session, response);
  return {
    ...response,
    visual,
    display: buildDisplay(visual),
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

function hasEnoughSubstantiveTokens(tokens: string[], minimumTokens: number): boolean {
  if (tokens.length < minimumTokens) return false;
  return new Set(tokens).size >= Math.ceil(minimumTokens / 2);
}

type LengthGateResult =
  | { ok: true; wordSet: Set<string> }
  | { ok: false; message: string };

function checkLengthGate(text: string, domainTerms: Set<string>, hatDef: HatDefinition): LengthGateResult {
  const tokens = filteredTokens(text, domainTerms);
  if (!hasEnoughSubstantiveTokens(tokens, hatDef.minimumTokens)) {
    return { ok: false, message: hatDef.lengthPushbackMessage };
  }
  return { ok: true, wordSet: tokenize(text, domainTerms) };
}

function findSimilarityViolation(
  hat: Hat, wordSet: Set<string>, wordSets: Map<Hat, Set<string>>, excludeHat: Hat,
): { otherHat: Hat } | null {
  for (const [otherHat, otherWords] of wordSets) {
    if (otherHat === excludeHat) continue;
    const threshold = getSimilarityThreshold(hat, otherHat);
    if (jaccardSimilarity(wordSet, otherWords) > threshold) {
      return { otherHat };
    }
  }
  return null;
}

function updatePairwiseSimilarities(hat: Hat, wordSet: Set<string>, session: Session): void {
  for (const [otherHat, otherWords] of session.wordSets) {
    if (otherHat === hat) continue;
    const key = [hat, otherHat].sort().join(':');
    session.similarities.set(key, jaccardSimilarity(wordSet, otherWords));
  }
}

function getSession(sm: SessionManager, sessionId: string): Session | ErrorResponse {
  const result = sm.getWithStatus(sessionId);
  if (result.session) return result.session;
  if (result.expired) return makeError('SESSION_EXPIRED', 'Session expired. Start a new session.');
  return makeError('SESSION_NOT_FOUND', 'Session not found.');
}

function handleStart(input: ToolInput, sm: SessionManager): ToolResponse {
  const ps = validateNonEmpty(input.problemStatement, 'problemStatement');
  if (typeof ps !== 'string') return ps;

  const category = categorizeProblem(ps);
  const hatOrder = getHatOrder(category);
  const session = sm.create(ps, category, hatOrder);

  const firstHat = hatOrder[0];
  const provocation = selectProvocation(firstHat, [], firstHat === 'blue');
  session.provocationsUsed.set(firstHat, [provocation]);
  session.activeChallenge = provocation;

  return buildSuccessResponse(session);
}

function handleThink(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const thought = validateNonEmpty(input.thought, 'thought');
  if (typeof thought !== 'string') return thought;

  const session = getSession(sm, sessionId);
  if ('error' in session) return session;
  if (session.status !== 'in_progress') {
    return makeError('INVALID_ACTION', `Cannot think when status is ${session.status}.`);
  }

  const currentHat = session.hatOrder[session.currentHatIndex];
  const hatDef = getHatDefinition(currentHat);
  const domainTerms = getDomainTerms(session.problemStatement);

  const lengthGate = checkLengthGate(thought, domainTerms, hatDef);
  if (!lengthGate.ok) {
    session.activeChallenge = lengthGate.message;
    return buildSuccessResponse(session, { pushback: true });
  }
  const { wordSet } = lengthGate;

  // Similarity check against completed hats
  const violation = findSimilarityViolation(currentHat, wordSet, session.wordSets, currentHat);
  if (violation) {
    const template = getPushbackTemplate(currentHat, violation.otherHat);
    const used = session.provocationsUsed.get(currentHat) ?? [];
    const provocation = selectProvocation(currentHat, used, false);
    if (provocation !== EXHAUSTION_MESSAGE) {
      session.provocationsUsed.set(currentHat, [...used, provocation]);
    }
    session.activeChallenge = `${template}\n${provocation}`;
    return buildSuccessResponse(session, { pushback: true });
  }

  // Accepted — store everything
  const thoughts = session.thoughts.get(currentHat) ?? [];
  thoughts.push(thought);
  session.thoughts.set(currentHat, thoughts);
  session.wordSets.set(currentHat, wordSet);
  updatePairwiseSimilarities(currentHat, wordSet, session);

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

  const session = getSession(sm, sessionId);
  if ('error' in session) return session;

  if (session.status === 'synthesizing' || session.status === 'premortem' || session.status === 'complete') {
    return makeError('INVALID_ACTION', `Cannot revisit when status is ${session.status}.`);
  }

  if (!session.thoughts.has(hat)) {
    return makeError('INVALID_HAT', `Hat ${hat} has not been completed yet.`);
  }

  const hatDef = getHatDefinition(hat);
  const domainTerms = getDomainTerms(session.problemStatement);

  const lengthGate = checkLengthGate(newInsight, domainTerms, hatDef);
  if (!lengthGate.ok) {
    session.activeChallenge = lengthGate.message;
    return buildSuccessResponse(session, { pushback: true });
  }

  const violation = findSimilarityViolation(hat, lengthGate.wordSet, session.wordSets, hat);
  if (violation) {
    session.activeChallenge = getPushbackTemplate(hat, violation.otherHat);
    return buildSuccessResponse(session, { pushback: true });
  }

  // Append insight
  const thoughts = session.thoughts.get(hat)!;
  thoughts.push(newInsight);

  // Recompute word set as union of all thoughts for this hat (previously tokenized ones plus the new insight)
  const combinedWords = new Set<string>(lengthGate.wordSet);
  for (const t of thoughts.slice(0, -1)) {
    for (const w of tokenize(t, domainTerms)) {
      combinedWords.add(w);
    }
  }
  session.wordSets.set(hat, combinedWords);
  updatePairwiseSimilarities(hat, combinedWords, session);

  // Replay activeChallenge — do NOT generate a new one
  return buildSuccessResponse(session);
}

function handleSynthesize(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;

  const session = getSession(sm, sessionId);
  if ('error' in session) return session;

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

function handlePremortem(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const failureAnalysis = validateNonEmpty(input.failureAnalysis, 'failureAnalysis');
  if (typeof failureAnalysis !== 'string') return failureAnalysis;

  const session = getSession(sm, sessionId);
  if ('error' in session) return session;

  if (session.status !== 'synthesizing') {
    return makeError('INVALID_ACTION', `Cannot run premortem when status is ${session.status}.`);
  }

  const domainTerms = getDomainTerms(session.problemStatement);
  const tokens = filteredTokens(failureAnalysis, domainTerms);
  if (!hasEnoughSubstantiveTokens(tokens, PREMORTEM_MINIMUM_TOKENS)) {
    return makeError('INVALID_ACTION', `Failure analysis is too short. Provide at least ${PREMORTEM_MINIMUM_TOKENS} substantive tokens.`);
  }

  session.failureAnalysis = failureAnalysis;
  session.status = 'premortem';
  session.activeChallenge = CLAIM_DECOMPOSITION_PROMPT;

  return buildSuccessResponse(session);
}

function handleComplete(input: ToolInput, sm: SessionManager): ToolResponse {
  const sessionId = validateNonEmpty(input.sessionId, 'sessionId');
  if (typeof sessionId !== 'string') return sessionId;
  const synthesis = validateNonEmpty(input.synthesis, 'synthesis');
  if (typeof synthesis !== 'string') return synthesis;

  const session = getSession(sm, sessionId);
  if ('error' in session) return session;

  if (session.status !== 'premortem') {
    return makeError('INVALID_ACTION', `Cannot complete when status is ${session.status}.`);
  }

  if (!input.claims || input.claims.length === 0) {
    return makeError('INVALID_ACTION', 'claims array is required and must be non-empty.');
  }
  for (const c of input.claims) {
    if (!c.claim || c.claim.trim().length === 0) {
      return makeError('INVALID_ACTION', 'Each claim must have a non-empty claim field.');
    }
    if (!isValidHat(c.sourceHat)) {
      return makeError('INVALID_HAT', `Invalid sourceHat in claim: ${c.sourceHat}.`);
    }
    if (typeof c.falsifiable !== 'boolean') {
      return makeError('INVALID_ACTION', 'Each claim must have a boolean falsifiable field.');
    }
    if (!c.status || !isValidClaimStatus(c.status)) {
      return makeError('INVALID_ACTION', `Each claim must have a valid status. Got: ${c.status}.`);
    }
    if (EVIDENCE_REQUIRED_STATUSES.has(c.status) && (!c.evidence || c.evidence.trim().length === 0)) {
      return makeError('INVALID_ACTION', `Claim with status '${c.status}' requires non-empty evidence.`);
    }
    if (METHOD_REQUIRED_STATUSES.has(c.status) && (!c.method || c.method.trim().length === 0)) {
      return makeError('INVALID_ACTION', `Claim with status '${c.status}' requires non-empty method.`);
    }
    if (c.confidence !== undefined && !isValidClaimConfidence(c.confidence)) {
      return makeError('INVALID_ACTION', `Invalid confidence value: ${c.confidence}. Must be low, medium, or high.`);
    }
  }

  const normalizedClaims: Claim[] = input.claims.map(c => ({
    ...c,
    confidence: c.confidence ?? 'low',
  }));

  session.synthesis = synthesis;
  session.claims = normalizedClaims;
  session.status = 'complete';
  session.activeChallenge = null;

  const thoughtsRecord: Record<string, string[]> = {};
  const provsRecord: Record<string, string[]> = {};
  for (const hat of ALL_HATS) {
    thoughtsRecord[hat] = session.thoughts.get(hat) ?? [];
    provsRecord[hat] = session.provocationsUsed.get(hat) ?? [];
  }

  const verifiedCount = normalizedClaims.filter(c => VERIFIED_STATUSES.has(c.status)).length;
  const falsifiedCount = normalizedClaims.filter(c => c.status === 'falsified').length;
  const uncheckedCount = normalizedClaims.filter(c => c.status === 'unchecked' || c.status === 'needs_evidence').length;
  const falsifiableNotVerified = normalizedClaims.filter(c => c.falsifiable && !VERIFIED_STATUSES.has(c.status)).length;
  const epistemicNotice = `This session produced ${normalizedClaims.length} claims: ${verifiedCount} marked with verification statuses, ${falsifiedCount} marked as falsified, ${uncheckedCount} unchecked/needs evidence. ${falsifiableNotVerified} claims are falsifiable but not verified. 0 claims independently verified by this tool.`;

  const summary: SessionSummary = {
    problemStatement: session.problemStatement,
    problemCategory: session.problemCategory,
    hatOrder: session.hatOrder,
    thoughts: thoughtsRecord,
    provocationsUsed: provsRecord,
    tensions: session.tensions,
    synthesis,
    failureAnalysis: session.failureAnalysis!,
    verificationManifest: normalizedClaims,
    epistemicNotice,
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
    case 'premortem': return handlePremortem(input, sm);
    case 'complete': return handleComplete(input, sm);
  }
}
