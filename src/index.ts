#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { handleToolCall } from './tool.js';
import { SessionManager } from './session.js';
import type { ToolInput } from './hats/types.js';

const sessionManager = new SessionManager();

// Cleanup expired sessions every 10 minutes
const cleanupTimer = setInterval(() => sessionManager.cleanup(), 600000) as unknown as { unref?: () => void };
cleanupTimer.unref?.();

const server = new McpServer({
  name: 'out-the-box-thinking',
  version: '0.1.0',
});

server.tool(
  'outOfTheBoxThinking',
  'Forces lateral/creative reasoning using Six Thinking Hats. Actions: start (submit problem), think (respond under current hat), revisit (re-examine completed hat), synthesize (get tension analysis), complete (submit final synthesis).',
  {
    action: z.enum(['start', 'think', 'revisit', 'synthesize', 'complete']),
    problemStatement: z.string().optional(),
    sessionId: z.string().optional(),
    thought: z.string().optional(),
    hat: z.string().optional(),
    newInsight: z.string().optional(),
    synthesis: z.string().optional(),
  },
  async (args) => {
    const input: ToolInput = {
      action: args.action,
      problemStatement: args.problemStatement,
      sessionId: args.sessionId,
      thought: args.thought,
      hat: args.hat,
      newInsight: args.newInsight,
      synthesis: args.synthesis,
    };

    const result = handleToolCall(input, sessionManager);

    return {
      content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
