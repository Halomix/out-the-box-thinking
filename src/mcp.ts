import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { handleToolCall } from './tool.js';
import type { ErrorResponse, ToolInput, ToolResponse } from './hats/types.js';
import { SessionManager } from './session.js';

const nonEmptyString = z.string().trim().min(1);
const optionalString = z.string().optional();
const hatSchema = z.enum(['white', 'red', 'black', 'yellow', 'green', 'blue']);
const optionalHatSchema = z.union([hatSchema, z.literal('')]).optional();
const claimStatusSchema = z.enum(['unchecked', 'needs_evidence', 'externally_sourced', 'experimentally_checked', 'mathematically_verified', 'falsified']);
const claimConfidenceSchema = z.enum(['low', 'medium', 'high']);
const claimSchema = z.object({
  claim: z.string(),
  sourceHat: hatSchema,
  falsifiable: z.boolean(),
  status: claimStatusSchema,
  evidence: z.string().optional(),
  method: z.string().optional(),
  confidence: claimConfidenceSchema.optional(),
});

export const toolListInputSchema = {
  action: z.enum(['start', 'think', 'revisit', 'synthesize', 'premortem', 'complete']),
  problemStatement: optionalString,
  sessionId: optionalString,
  thought: optionalString,
  hat: optionalHatSchema,
  newInsight: optionalString,
  synthesis: optionalString,
  failureAnalysis: optionalString,
  claims: z.array(claimSchema).optional(),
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
    claims: z.array(claimSchema).optional(),
  }),
  z.object({
    action: z.literal('complete'),
    sessionId: nonEmptyString,
    synthesis: nonEmptyString,
    claims: z.array(claimSchema).min(1),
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
    ? handleToolCall(parsed.data as ToolInput, sessionManager)
    : makeError(parsed.error.issues.map(issue => issue.message).join('; '));

  return toMcpResult(result);
}

export function registerOutOfTheBoxTool(server: McpServer, sessionManager: SessionManager): void {
  server.registerTool(
    'outOfTheBoxThinking',
    {
      description: 'Forces lateral/creative reasoning using Six Thinking Hats. Actions: start (submit problem), think (respond under current hat), revisit (re-examine completed hat), synthesize (get tension analysis), premortem (assume failure — required before completing), complete (submit synthesis with atomic claims).',
      inputSchema: toolListInputSchema,
    },
    async args => handleMcpToolCall(args, sessionManager),
  );
}
