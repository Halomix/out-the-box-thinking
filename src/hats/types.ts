export type Hat = 'white' | 'red' | 'black' | 'yellow' | 'green' | 'blue';
export type ProblemCategory = 'risk' | 'creative' | 'analytical' | 'interpersonal' | 'default';
export type SessionStatus = 'in_progress' | 'ready_to_synthesize' | 'synthesizing' | 'premortem' | 'complete';
export type HatStatus = 'pending' | 'in_progress' | 'completed';
export type ErrorCode = 'SESSION_NOT_FOUND' | 'SESSION_EXPIRED' | 'INVALID_ACTION' | 'INVALID_HAT';
export type ClaimStatus = 'unchecked' | 'needs_evidence' | 'externally_sourced' | 'experimentally_checked' | 'mathematically_verified' | 'falsified';
export type ClaimConfidence = 'low' | 'medium' | 'high';

export const ALL_HATS = ['white', 'red', 'black', 'yellow', 'green', 'blue'] as const satisfies readonly Hat[];
export const ALL_CATEGORIES: ProblemCategory[] = ['risk', 'creative', 'analytical', 'interpersonal', 'default'];
export const ALL_ACTIONS = ['start', 'think', 'revisit', 'synthesize', 'premortem', 'complete'] as const satisfies readonly ToolInput['action'][];

export const ALL_CLAIM_STATUSES = ['unchecked', 'needs_evidence', 'externally_sourced', 'experimentally_checked', 'mathematically_verified', 'falsified'] as const satisfies readonly ClaimStatus[];
export const ALL_CLAIM_CONFIDENCES = ['low', 'medium', 'high'] as const satisfies readonly ClaimConfidence[];
export const EVIDENCE_REQUIRED_STATUSES = new Set<ClaimStatus>(['externally_sourced', 'experimentally_checked', 'mathematically_verified', 'falsified']);
export const METHOD_REQUIRED_STATUSES = new Set<ClaimStatus>(['experimentally_checked', 'mathematically_verified', 'falsified']);
export const VERIFIED_STATUSES = new Set<ClaimStatus>(['externally_sourced', 'experimentally_checked', 'mathematically_verified']);

const VALID_HATS = new Set<string>(ALL_HATS);
const VALID_ACTIONS = new Set<string>(ALL_ACTIONS);
const VALID_CLAIM_STATUSES = new Set<string>(ALL_CLAIM_STATUSES);
const VALID_CLAIM_CONFIDENCES = new Set<string>(ALL_CLAIM_CONFIDENCES);

export function isValidHat(value: string): value is Hat {
  return VALID_HATS.has(value);
}

export function isValidAction(value: string): value is ToolInput['action'] {
  return VALID_ACTIONS.has(value);
}

export function isValidClaimStatus(value: string): value is ClaimStatus {
  return VALID_CLAIM_STATUSES.has(value);
}

export function isValidClaimConfidence(value: string): value is ClaimConfidence {
  return VALID_CLAIM_CONFIDENCES.has(value);
}

export interface HatDefinition {
  hat: Hat;
  name: string;
  purpose: string;
  provocations: string[];
  framingProvocations?: string[];
  minimumTokens: number;
  lengthPushbackMessage: string;
}

export interface TensionPair {
  hatA: Hat;
  hatB: Hat;
  similarity: number;
  challenge: string;
}

export interface Claim {
  claim: string;
  sourceHat: Hat;
  falsifiable: boolean;
  status: ClaimStatus;
  evidence?: string;
  method?: string;
  confidence?: ClaimConfidence;
}

export interface SessionSummary {
  problemStatement: string;
  problemCategory: ProblemCategory;
  hatOrder: Hat[];
  thoughts: Record<Hat, string[]>;
  provocationsUsed: Record<Hat, string[]>;
  stimuliUsed: string[];
  tensions: TensionPair[];
  synthesis: string;
  failureAnalysis: string;
  verificationManifest: Claim[];
  epistemicNotice: string;
}

export interface VisualState {
  title: string;
  step: number;
  totalSteps: number;
  currentHat: Hat | null;
  currentHatName: string | null;
  statusLine: string;
  progressLine: string;
  challengeLine: string;
  tensionsLine?: string;
  summaryLine?: string;
}

export interface SuccessResponse {
  sessionId: string;
  currentHat: Hat | null;
  hatProgress: Record<Hat, HatStatus>;
  challenge: string | null;
  pushback: boolean;
  visual: VisualState;
  display: string;
  tensions?: TensionPair[];
  summary?: SessionSummary;
  status: SessionStatus;
}

export interface ErrorResponse {
  error: true;
  code: ErrorCode;
  message: string;
}

export type ToolResponse = SuccessResponse | ErrorResponse;

export interface ToolInput {
  action: 'start' | 'think' | 'revisit' | 'synthesize' | 'premortem' | 'complete';
  problemStatement?: string;
  sessionId?: string;
  thought?: string;
  hat?: Hat;
  newInsight?: string;
  synthesis?: string;
  failureAnalysis?: string;
  claims?: Claim[];
}

export interface Session {
  id: string;
  problemStatement: string;
  problemCategory: ProblemCategory;
  hatOrder: Hat[];
  currentHatIndex: number;
  thoughts: Map<Hat, string[]>;
  provocationsUsed: Map<Hat, string[]>;
  stimuliUsed: string[];
  personasUsed: Map<Hat, string[]>;
  activeChallenge: string | null;
  wordSets: Map<Hat, Set<string>>;
  similarities: Map<string, number>;
  tensions: TensionPair[];
  synthesis: string | null;
  failureAnalysis: string | null;
  claims: Claim[];
  status: SessionStatus;
  createdAt: Date;
  lastAccessedAt: Date;
}
