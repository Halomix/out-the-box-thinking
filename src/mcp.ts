import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { handleToolCall } from './tool.js';
import type { ErrorResponse, ToolInput, ToolResponse } from './hats/types.js';
import { ALL_HATS, ALL_ACTIONS, ALL_CLAIM_STATUSES, ALL_CLAIM_CONFIDENCES } from './hats/types.js';
import { SessionManager } from './session.js';

export const MAX_TEXT_LENGTH = 12000;
export const MAX_CLAIMS = 50;
export const MAX_CLAIM_TEXT_LENGTH = 2000;

const nonEmptyString = z.string().trim().min(1).max(MAX_TEXT_LENGTH);
const optionalString = z.string().trim().max(MAX_TEXT_LENGTH).optional();
const actionSchema = z.enum(ALL_ACTIONS);
const hatSchema = z.enum(ALL_HATS);
const optionalHatSchema = z.union([hatSchema, z.literal('')]).optional();
const claimStatusSchema = z.enum(ALL_CLAIM_STATUSES);
const claimConfidenceSchema = z.enum(ALL_CLAIM_CONFIDENCES);
const claimSchema = z.object({
  claim: z.string().trim().min(1).max(MAX_CLAIM_TEXT_LENGTH),
  sourceHat: hatSchema,
  falsifiable: z.boolean(),
  status: claimStatusSchema,
  evidence: z.string().trim().max(MAX_CLAIM_TEXT_LENGTH).optional(),
  method: z.string().trim().max(MAX_CLAIM_TEXT_LENGTH).optional(),
  confidence: claimConfidenceSchema.optional(),
});

export const toolListInputSchema = {
  action: actionSchema,
  problemStatement: optionalString,
  sessionId: optionalString,
  thought: optionalString,
  hat: optionalHatSchema,
  newInsight: optionalString,
  synthesis: optionalString,
  failureAnalysis: optionalString,
  claims: z.array(claimSchema).max(MAX_CLAIMS).optional(),
};

export const toolInputSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('start'),
    problemStatement: nonEmptyString,
    sessionId: optionalString,
    thought: optionalString,
    hat: optionalHatSchema,
    newInsight: optionalString,
    synthesis: optionalString,
  }),
  z.object({
    action: z.literal('think'),
    sessionId: nonEmptyString,
    thought: nonEmptyString,
    problemStatement: optionalString,
    hat: optionalHatSchema,
    newInsight: optionalString,
    synthesis: optionalString,
  }),
  z.object({
    action: z.literal('revisit'),
    sessionId: nonEmptyString,
    hat: hatSchema,
    newInsight: nonEmptyString,
    problemStatement: optionalString,
    thought: optionalString,
    synthesis: optionalString,
  }),
  z.object({
    action: z.literal('synthesize'),
    sessionId: nonEmptyString,
    problemStatement: optionalString,
    thought: optionalString,
    hat: optionalHatSchema,
    newInsight: optionalString,
    synthesis: optionalString,
  }),
  z.object({
    action: z.literal('premortem'),
    sessionId: nonEmptyString,
    failureAnalysis: nonEmptyString,
    problemStatement: optionalString,
    thought: optionalString,
    hat: optionalHatSchema,
    newInsight: optionalString,
    synthesis: optionalString,
    claims: z.array(claimSchema).max(MAX_CLAIMS).optional(),
  }),
  z.object({
    action: z.literal('complete'),
    sessionId: nonEmptyString,
    synthesis: nonEmptyString,
    claims: z.array(claimSchema).min(1).max(MAX_CLAIMS),
    problemStatement: optionalString,
    thought: optionalString,
    hat: optionalHatSchema,
    newInsight: optionalString,
    failureAnalysis: optionalString,
  }),
]);

function makeError(message: string): ErrorResponse {
  return { error: true, code: 'INVALID_ACTION', message };
}

function toMcpResult(result: ToolResponse) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
    ...('error' in result ? { isError: true } : {}),
  };
}

export async function handleMcpToolCall(args: unknown, sessionManager: SessionManager) {
  const parsed = toolInputSchema.safeParse(args);
  const result = parsed.success
    ? await handleToolCall(parsed.data as ToolInput, sessionManager)
    : makeError(parsed.error.issues.map(issue => issue.message).join('; '));

  return toMcpResult(result);
}

export function registerOutOfTheBoxTool(server: McpServer, sessionManager: SessionManager): void {
  server.registerTool(
    'outOfTheBoxThinking',
    {
      description: 'Structured lateral thinking using Six Thinking Hats, ending in a convergent, actionable answer. Actions: start (submit problem), think (respond under the current hat; Green Hat requires a numbered list of 3+ distinct ideas), revisit (add an insight to a completed hat), synthesize (get the tensions to resolve, then draft your answer), premortem (stress-test the draft — required), complete (submit the revised synthesis with atomic claims).',
      inputSchema: toolListInputSchema,
    },
    async args => handleMcpToolCall(args, sessionManager),
  );
}
