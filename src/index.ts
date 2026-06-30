#!/usr/bin/env node

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { SessionManager } from './session.js';
import { registerOutOfTheBoxTool } from './mcp.js';
import { handleStartupFailure } from './startup.js';

const sessionManager = new SessionManager();

// Cleanup expired sessions every 10 minutes
const cleanupTimer = setInterval(() => sessionManager.cleanup(), 600000) as unknown as { unref?: () => void };
cleanupTimer.unref?.();

const server = new McpServer({
  name: 'out-the-box-thinking',
  version: '0.1.0',
});

registerOutOfTheBoxTool(server, sessionManager);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(handleStartupFailure);
