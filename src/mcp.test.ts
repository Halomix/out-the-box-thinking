import { describe, expect, it } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { handleMcpToolCall, registerOutOfTheBoxTool, toolInputSchema } from './mcp.js';
import { SessionManager } from './session.js';

function parseResult(result: Awaited<ReturnType<typeof handleMcpToolCall>>) {
  return JSON.parse(result.content[0]?.text ?? '{}');
}

describe('MCP boundary', () => {
  it('starts with only problemStatement and no dummy action fields', async () => {
    const result = await handleMcpToolCall({
      action: 'start',
      problemStatement: 'Invent a new type of AI model.',
    }, new SessionManager());

    expect(result.isError).toBeUndefined();
    const payload = parseResult(result);
    expect(payload.status).toBe('in_progress');
    expect(payload.sessionId).toBeTruthy();
  });

  it('ignores blank fields that are irrelevant to the selected action', async () => {
    const result = await handleMcpToolCall({
      action: 'start',
      problemStatement: 'Invent a new type of AI model.',
      sessionId: '',
      thought: '',
      newInsight: '',
      synthesis: '',
    }, new SessionManager());

    expect(result.isError).toBeUndefined();
    expect(parseResult(result).status).toBe('in_progress');
  });

  it('still rejects blank required fields for the selected action', async () => {
    const result = await handleMcpToolCall({
      action: 'think',
      sessionId: '',
      thought: 'valid thought',
    }, new SessionManager());

    expect(result.isError).toBe(true);
    expect(result.content[0]?.text).toContain('INVALID_ACTION');
  });

  it('marks tool-origin errors as MCP errors', async () => {
    const result = await handleMcpToolCall({ action: 'synthesize', sessionId: 'missing-session' }, new SessionManager());

    expect(result.isError).toBe(true);
    expect(result.content[0]?.type).toBe('text');
    expect(result.content[0]?.text).toContain('SESSION_NOT_FOUND');
  });

  it('registers a listable object-shaped input schema for MCP clients', () => {
    const server = new McpServer({ name: 'test', version: '0.0.0' });
    registerOutOfTheBoxTool(server, new SessionManager());

    const tool = (server as any)._registeredTools.outOfTheBoxThinking;
    const shape = tool.inputSchema._zod.def.shape;
    expect(tool.inputSchema._zod.def.type).toBe('object');
    expect(shape.action).toBeTruthy();
    expect(shape.problemStatement).toBeTruthy();
    expect(shape.hat).toBeTruthy();
  });

  it('rejects invalid hats at the exposed input schema boundary', () => {
    const result = toolInputSchema.safeParse({
      action: 'revisit',
      sessionId: 'session-1',
      hat: 'purple',
      newInsight: 'fresh perspective',
    });

    expect(result.success).toBe(false);
  });

  it('rejects oversized text inputs and claim arrays at the boundary', () => {
    expect(toolInputSchema.safeParse({
      action: 'start',
      problemStatement: 'x'.repeat(12001),
    }).success).toBe(false);

    expect(toolInputSchema.safeParse({
      action: 'complete',
      sessionId: 'session-1',
      synthesis: 'valid synthesis',
      claims: Array.from({ length: 51 }, (_, i) => ({
        claim: `claim ${i}`,
        sourceHat: 'blue',
        falsifiable: true,
        status: 'unchecked',
      })),
    }).success).toBe(false);
  });

  it('allows empty strings when the field is optional for the action', () => {
    const result = toolInputSchema.safeParse({
      action: 'start',
      problemStatement: 'real problem',
      thought: '   ',
    });

    expect(result.success).toBe(true);
  });

  it('completes a full lifecycle through the MCP boundary', async () => {
    const sm = new SessionManager();
    const start = parseResult(await handleMcpToolCall({
      action: 'start',
      problemStatement: 'How should we redesign authentication for better security and user experience?',
    }, sm));

    // Security stems to the risk category, whose order is black, white, red, yellow, green, blue.
    const hatThoughts = [
      'Biometric reader hardware failures create total lockout scenarios. Third party provider outages cascade into downtime. Template storage liability multiplies breach severity exponentially. Vendor dependency introduces catastrophic collapse points.',
      'Baseline metrics show 50000 daily active sessions with 24 hour cookie expiry. OAuth2 adoption sits 15 percent. Password reset completion averages 3 minutes. Database stores bcrypt hashed credentials cost factor 12.',
      'Frustrated anxious overwhelmed punished angry exhausted suspicious uneasy burned tired.',
      'Passwordless eliminates credential stuffing entirely. Support ticket volume for resets drops zero. Industry recognition case study drives brand valuation upward. Conversion funnel friction disappears customer satisfaction retention rises.',
      // Green Hat: one response containing 3+ enumerated distinct ideas
      '1. Buildings recognizing inhabitants by walking gait rhythm, continuous ambient verification replacing explicit checkpoint gates.\n2. Cryptographic proof of work tied to device entropy, where each interaction generates a challenge only the legitimate owner solves through accumulated behavioral patterns.\n3. Social graph attestation where trusted contacts vouch for identity through decentralized consensus, recovery through human relationships.\nMost promising: ambient verification because it removes friction without new hardware.',
      'Synthesizing across all prior perspectives reveals structural tension. Simplicity robustness contradiction dissolves through behavioral approaches. Reframing paradigm from gatekeeping toward ambient trust reshapes methodology coordination governance facilitation.',
    ];

    let last = start;
    for (const thought of hatThoughts) {
      const response = await handleMcpToolCall({ action: 'think', sessionId: start.sessionId, thought }, sm);
      expect(response.isError).toBeUndefined();
      last = parseResult(response);
    }

    expect(last.status).toBe('ready_to_synthesize');
    expect(last.currentHat).toBeNull();
    expect(last.display).toContain('Ready to synthesize');
    expect(last.visual.progressLine).toContain('✓');

    const synthesize = parseResult(await handleMcpToolCall({ action: 'synthesize', sessionId: start.sessionId }, sm));
    expect(synthesize.status).toBe('synthesizing');
    expect(synthesize.tensions.length).toBeGreaterThan(0);

    const premortem = parseResult(await handleMcpToolCall({
      action: 'premortem',
      sessionId: start.sessionId,
      failureAnalysis: 'The synthesis failed because we assumed database optimization would solve application layer serialization bottlenecks without measuring where time was actually spent across the entire request lifecycle in production traffic',
    }, sm));
    expect(premortem.status).toBe('premortem');
    expect(premortem.challenge).toContain('atomic claims');

    const complete = parseResult(await handleMcpToolCall({
      action: 'complete',
      sessionId: start.sessionId,
      synthesis: 'Use layered adaptive authentication with invisible behavioral checks and explicit challenges only for anomalies.',
      claims: [
        { claim: 'Database latency is 450ms p99', sourceHat: 'white', falsifiable: true, status: 'externally_sourced', evidence: 'APM dashboard measurement' },
        { claim: 'Event sourcing eliminates coordination bottlenecks', sourceHat: 'green', falsifiable: true, status: 'unchecked' },
        { claim: 'Team is frustrated with current performance', sourceHat: 'red', falsifiable: false, status: 'unchecked' },
      ],
    }, sm));
    expect(complete.status).toBe('complete');
    expect(complete.summary.problemStatement).toBeTruthy();
    expect(complete.summary.hatOrder.length).toBe(6);
    expect(Object.keys(complete.summary.provocationsUsed).length).toBe(6);
    expect(complete.summary.failureAnalysis).toBeTruthy();
    expect(complete.summary.verificationManifest).toHaveLength(3);
    expect(complete.summary.epistemicNotice).toContain('1 marked with verification statuses');
    expect(complete.summary.epistemicNotice).toContain('0 claims independently verified by this tool');
  });
});
