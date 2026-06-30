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

  it('completes a full start → think×6 → synthesize → complete lifecycle', () => {
    // Start
    const r1 = handleToolCall({ action: 'start', problemStatement: 'How should we redesign the authentication system for better security and user experience?' }, sm);
    expect(isSuccess(r1)).toBe(true);
    if (!isSuccess(r1)) return;
    expect(r1.status).toBe('in_progress');
    expect(r1.currentHat).toBeTruthy();
    expect(r1.challenge).toBeTruthy();

    const sessionId = r1.sessionId;

    // Think through all 6 hats
    const hatThoughts = [
      'The current system uses session cookies with a 24-hour expiry. We have 50,000 daily active users. Multi-factor authentication is not implemented. OAuth2 is available but adoption is only 15%. Password reset flow averages 3 minutes completion time.',
      'Something feels fundamentally wrong about adding more complexity to authentication. Users already hate logging in. My gut says we should be removing steps not adding them. The whole approach feels backwards.',
      'If we implement biometric auth and the fingerprint reader fails, users are completely locked out. Social login dependency on third parties means their outage becomes our outage. Storing biometric templates creates a massive liability if breached.',
      'If we nail passwordless auth, we eliminate the entire category of credential stuffing attacks. Customer support tickets for password resets drop to zero. We could become a case study for modern auth done right.',
      'What if users authenticated through their behavior patterns instead of explicit credentials? Like a building that recognizes you by your walking gait. Or what if authentication was continuous rather than a single gate?',
      'Looking back at all perspectives, the strongest tension is between wanting simplicity and needing security. The creative idea about behavioral patterns actually addresses both. We have been framing this as security vs usability when it might be neither.',
    ];

    for (const thought of hatThoughts) {
      const r = handleToolCall({ action: 'think', sessionId, thought }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) expect(r.pushback).toBe(false);
    }

    // Verify ready_to_synthesize
    const session = sm.get(sessionId);
    expect(session?.status).toBe('ready_to_synthesize');

    // Synthesize
    const rSynth = handleToolCall({ action: 'synthesize', sessionId }, sm);
    expect(isSuccess(rSynth)).toBe(true);
    if (isSuccess(rSynth)) {
      expect(rSynth.status).toBe('synthesizing');
      expect(rSynth.tensions).toBeDefined();
      expect(rSynth.tensions!.length).toBeGreaterThan(0);
      expect(rSynth.tensions!.length).toBeLessThanOrEqual(3);
      expect(rSynth.challenge).toBeTruthy();
    }

    // Complete
    const rComplete = handleToolCall({
      action: 'complete', sessionId,
      synthesis: 'The solution is a layered adaptive authentication system that uses behavioral biometrics as a continuous passive layer, with explicit multi-factor only triggered when behavior anomalies are detected. This resolves the security-simplicity tension by making strong security invisible in the common case.',
    }, sm);
    expect(isSuccess(rComplete)).toBe(true);
    if (isSuccess(rComplete)) {
      expect(rComplete.status).toBe('complete');
      expect(rComplete.challenge).toBeNull();
      expect(rComplete.summary).toBeDefined();
      expect(rComplete.summary!.synthesis).toBeTruthy();
      expect(rComplete.summary!.tensions.length).toBeGreaterThan(0);
      expect(Object.keys(rComplete.summary!.thoughts).length).toBe(6);
    }
  });
});
