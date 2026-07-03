import { describe, it, expect, beforeEach } from 'vitest';
import { handleToolCall } from './tool.js';
import { SessionManager } from './session.js';
import type { SuccessResponse, ErrorResponse } from './hats/types.js';

function isError(r: any): r is ErrorResponse { return r.error === true; }
function isSuccess(r: any): r is SuccessResponse { return !('error' in r); }

describe('full session lifecycle', () => {
  let sm: SessionManager;

  beforeEach(() => {
    sm = new SessionManager();
  });

  it('completes a full start → think×6 → synthesize → complete lifecycle', async () => {
    // Start
    const r1 = await handleToolCall({ action: 'start', problemStatement: 'How should we redesign the authentication system for better security and user experience?' }, sm);
    expect(isSuccess(r1)).toBe(true);
    if (!isSuccess(r1)) return;
    expect(r1.status).toBe('in_progress');
    expect(r1.currentHat).toBeTruthy();
    expect(r1.challenge).toBeTruthy();

    const sessionId = r1.sessionId;

    // Think through all 6 hats
    // "security" stems to the risk category, whose order is black, white, red, yellow, green, blue
    const hatThoughts = [
      'Biometric reader hardware failures create total lockout scenarios. Third party social provider outages cascade into our downtime. Template storage liability multiplies breach severity exponentially. Vendor dependency introduces single points of catastrophic collapse.',
      'Current baseline metrics show 50000 daily active sessions with 24 hour cookie expiry. OAuth2 adoption sits at 15 percent. Password reset completion averages 3 minutes. Database stores bcrypt hashed credentials with cost factor 12.',
      'Frustrated anxious overwhelmed. Every login prompt feels like punishment. Gut reaction says tear it all down. Angry that we keep piling on complexity instead of respecting people.',
      'Passwordless eliminates credential stuffing entirely. Support ticket volume for resets drops to zero. Industry recognition as a case study drives brand valuation upward. Conversion funnel friction disappears completely.',
      // Green Hat: one response containing 3+ enumerated distinct ideas
      '1. Buildings recognizing inhabitants by walking gait rhythm, continuous ambient verification replacing explicit checkpoints.\n2. Cryptographic proof of work tied to device entropy, each interaction generating challenges only the legitimate owner solves behaviorally.\n3. Social graph attestation where trusted contacts vouch for identity through decentralized consensus, recovery through human relationships.\nMost promising: ambient verification because it removes friction without new hardware.',
      'Synthesizing across all prior perspectives reveals a core structural tension. Simplicity and robustness appear contradictory but behavioral approaches dissolve that dichotomy. Reframing the entire paradigm from gatekeeping toward ambient trust reshapes our methodology.',
    ];

    for (const thought of hatThoughts) {
      const r = await handleToolCall({ action: 'think', sessionId, thought }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) expect(r.pushback).toBe(false);
    }

    // Verify ready_to_synthesize
    const session = sm.get(sessionId);
    expect(session?.status).toBe('ready_to_synthesize');

    // Synthesize
    const rSynth = await handleToolCall({ action: 'synthesize', sessionId }, sm);
    expect(isSuccess(rSynth)).toBe(true);
    if (isSuccess(rSynth)) {
      expect(rSynth.status).toBe('synthesizing');
      expect(rSynth.tensions).toBeDefined();
      expect(rSynth.tensions!.length).toBeGreaterThan(0);
      expect(rSynth.tensions!.length).toBeLessThanOrEqual(3);
      expect(rSynth.challenge).toBeTruthy();
    }

    // Pre-mortem
    const rPre = await handleToolCall({
      action: 'premortem',
      sessionId,
      failureAnalysis: 'The synthesis failed because we assumed database optimization would solve application layer serialization bottlenecks without measuring where time was actually spent across the entire request lifecycle in production traffic',
    }, sm) as SuccessResponse;
    expect(isSuccess(rPre)).toBe(true);
    if (isSuccess(rPre)) {
      expect(rPre.status).toBe('premortem');
      expect(rPre.challenge).toContain('atomic claims');
    }

    // Complete
    const rComplete = await handleToolCall({
      action: 'complete', sessionId,
      synthesis: 'The solution is a layered adaptive authentication system that uses behavioral biometrics as a continuous passive layer, with explicit multi-factor only triggered when behavior anomalies are detected. This resolves the security-simplicity tension by making strong security invisible in the common case.',
      claims: [
        { claim: 'Database latency is 450ms p99', sourceHat: 'white' as const, falsifiable: true, status: 'externally_sourced' as const, evidence: 'APM dashboard measurement' },
        { claim: 'Event sourcing eliminates coordination bottlenecks', sourceHat: 'green' as const, falsifiable: true, status: 'unchecked' as const },
        { claim: 'Team is frustrated with current performance', sourceHat: 'red' as const, falsifiable: false, status: 'unchecked' as const },
      ],
    }, sm);
    expect(isSuccess(rComplete)).toBe(true);
    if (isSuccess(rComplete)) {
      expect(rComplete.status).toBe('complete');
      expect(rComplete.challenge).toBeNull();
      expect(rComplete.summary).toBeDefined();
      expect(rComplete.summary!.synthesis).toBeTruthy();
      expect(rComplete.summary!.tensions.length).toBeGreaterThan(0);
      expect(Object.keys(rComplete.summary!.thoughts).length).toBe(6);
      expect(rComplete.summary!.failureAnalysis).toBeTruthy();
      expect(rComplete.summary!.verificationManifest).toHaveLength(3);
      expect(rComplete.summary!.epistemicNotice).toContain('1 marked with verification statuses');
      expect(rComplete.summary!.epistemicNotice).toContain('0 claims independently verified by this tool');
    }
  });
});
