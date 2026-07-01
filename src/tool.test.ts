import { describe, it, expect, beforeEach } from 'vitest';
import { handleToolCall } from './tool.js';
import { SessionManager } from './session.js';
import type { ToolInput, ErrorResponse, SuccessResponse } from './hats/types.js';

function isError(r: any): r is ErrorResponse { return r.error === true; }
function isSuccess(r: any): r is SuccessResponse { return !('error' in r); }

describe('handleToolCall', () => {
  let sm: SessionManager;

  function completeAllHats(problem = 'How do we optimize performance?'): { sessionId: string; lastResponse: SuccessResponse } {
    const start = handleToolCall({ action: 'start', problemStatement: problem }, sm);
    if (!isSuccess(start)) throw new Error('start failed');
    const hatThoughts = [
      'Database queries execute slowly P95 latency 800ms measured. Cache miss rate 95 percent. CPU utilization 20 percent. Memory consumption stable. Network bandwidth underutilized. Query count peaks 500 per second. Profiling instrumentation absent revealing unknown bottlenecks.',
      'Catastrophic failure risk exists if database crashes under load. Single vulnerability exposes entire system. Vendor lock-in creates budget overrun danger. Rollback strategy absent leaving teams stranded. Downstream integrations breaking threatens stability. Deployment window too narrow increasing incident probability.',
      'Anxious frustrated burned exhausted firefighting midnight incidents morale collapsing.',
      'Precomputed materialized sharding serverless paradigm shift. Eliminate relational storage entirely replacing event sourcing CQRS. Radical redesign removing constraints enabling breakthrough innovations beyond conventional wisdom. Globally distributed edge nodes unconventional topology inverting traditional request patterns.',
      'Competitive advantage emerges faster response customer satisfaction scores improving retention rates increasing revenue uplift conversion benchmark. Market leadership strengthens industry recognition investor confidence grows valuation higher exit partnership ecosystem flourishing.',
      'Retrospective sprint velocity declining ceremony facilitation consensus prioritization coordination stakeholder alignment iterate methodology governance framework.',
    ];

    let lastResponse: SuccessResponse = start;
    for (const thought of hatThoughts) {
      const response = handleToolCall({ action: 'think', sessionId: start.sessionId, thought }, sm);
      if (!isSuccess(response)) throw new Error('think failed');
      lastResponse = response;
    }

    return { sessionId: start.sessionId, lastResponse };
  }

  beforeEach(() => {
    sm = new SessionManager();
  });

  describe('input validation', () => {
    it('rejects missing action', () => {
      const r = handleToolCall({} as ToolInput, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });

    it('rejects start with empty problemStatement', () => {
      const r = handleToolCall({ action: 'start', problemStatement: '  ' }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });

    it('rejects think with missing sessionId', () => {
      const r = handleToolCall({ action: 'think', thought: 'hello' }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });

    it('rejects unknown sessionId', () => {
      const r = handleToolCall({ action: 'think', sessionId: 'fake', thought: 'hello' }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('SESSION_NOT_FOUND');
    });
  });

  describe('start action', () => {
    it('creates a session and returns first hat', () => {
      const r = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.sessionId).toBeTruthy();
        expect(r.currentHat).toBeTruthy();
        expect(r.status).toBe('in_progress');
        expect(r.challenge).toBeTruthy();
        expect(r.pushback).toBe(false);
        expect(r.visual.title).toBe('Out-of-the-Box Thinking');
        expect(r.visual.step).toBe(1);
        expect(r.visual.totalSteps).toBe(6);
        expect(r.visual.statusLine).toContain('Hat 1/6');
        expect(r.visual.progressLine).toContain('◉');
        expect(r.display).toContain('Out-of-the-Box Thinking');
        expect(r.display).toContain('Challenge:');
      }
    });
  });

  describe('think action', () => {
    function startSession(problem = 'How do we optimize performance?'): string {
      const r = handleToolCall({ action: 'start', problemStatement: problem }, sm);
      if (isSuccess(r)) return r.sessionId;
      throw new Error('start failed');
    }

    it('accepts a valid thought and advances to next hat', () => {
      const sessionId = startSession();
      const r = handleToolCall({
        action: 'think', sessionId,
        thought: 'Database queries execute slowly P95 latency measured 800ms. Cache miss rate 95 percent. CPU utilization 20 percent. Memory consumption stable. Network bandwidth underutilized. Query count peaks 500 per second. Profiling instrumentation absent from application tier revealing unknown bottlenecks.',
      }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.pushback).toBe(false);
        expect(r.status).toBe('in_progress');
      }
    });

    it('pushes back on too-short response', () => {
      const sessionId = startSession();
      const r = handleToolCall({ action: 'think', sessionId, thought: 'yes' }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.pushback).toBe(true);
        expect(r.visual.statusLine).toContain('Pushback');
        expect(r.display).toContain('Pushback');
        expect(r.display).toContain('Challenge:');
      }

      const session = sm.get(sessionId);
      expect(session?.currentHatIndex).toBe(0);
      expect(session?.thoughts.size).toBe(0);
      expect(session?.wordSets.size).toBe(0);
    });

    it('pushes back when minimum length is met only by repeating the same token', () => {
      const sessionId = startSession();
      const repeatedTokens = Array.from({ length: 20 }, () => 'latency').join(' ');
      const r = handleToolCall({ action: 'think', sessionId, thought: repeatedTokens }, sm);

      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.pushback).toBe(true);
      }
    });

    it('does not persist or advance a similarity-rejected thought', () => {
      const sessionId = startSession('neutral planning question');
      const first = handleToolCall({
        action: 'think', sessionId,
        thought: 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega',
      }, sm);
      expect(isSuccess(first)).toBe(true);

      const rejected = handleToolCall({
        action: 'think', sessionId,
        thought: 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau upsilon phi chi psi omega',
      }, sm);
      expect(isSuccess(rejected)).toBe(true);
      if (isSuccess(rejected)) {
        expect(rejected.pushback).toBe(true);
      }

      const session = sm.get(sessionId);
      expect(session?.currentHatIndex).toBe(1);
      expect(session?.thoughts.size).toBe(1);
      expect(session?.wordSets.size).toBe(1);
      expect(session?.similarities.size).toBe(0);
    });

    it('completes all hats and reaches ready_to_synthesize', () => {
      const { sessionId, lastResponse } = completeAllHats();
      const session = sm.get(sessionId);
      expect(session?.status).toBe('ready_to_synthesize');
      expect(lastResponse.status).toBe('ready_to_synthesize');
      expect(lastResponse.currentHat).toBeNull();
      expect(lastResponse.challenge).toContain('Call synthesize');
      expect(lastResponse.visual.statusLine).toContain('Ready to synthesize');
      expect(lastResponse.visual.progressLine).toContain('✓');
      expect(lastResponse.display).toContain('Ready to synthesize');
    });
  });

  describe('revisit action', () => {
    function completeOneHat(): { sessionId: string; completedHat: string } {
      const r1 = handleToolCall({ action: 'start', problemStatement: 'optimize performance data analysis' }, sm);
      if (!isSuccess(r1)) throw new Error('start failed');
      const completedHat = r1.currentHat!;
      const r2 = handleToolCall({
        action: 'think', sessionId: r1.sessionId,
        thought: 'Database queries execute slowly P95 latency measured 800ms. Cache miss rate 95 percent. CPU utilization 20 percent. Memory consumption stable. Network bandwidth underutilized. Query count peaks 500 per second. Profiling instrumentation absent revealing unknown bottlenecks.',
      }, sm);
      if (!isSuccess(r2)) throw new Error('think failed');
      return { sessionId: r1.sessionId, completedHat };
    }

    it('accepts revisit of a completed hat', () => {
      const { sessionId, completedHat } = completeOneHat();
      const r = handleToolCall({
        action: 'revisit', sessionId, hat: completedHat,
        newInsight: 'Actually further reflection surfaced additional concern regarding caching layer misconfiguration doubling query volume across replica shards nobody had instrumented before this review uncovered the gap systematically.',
      }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) expect(r.pushback).toBe(false);
    });

    it('rejects a too-short revisit insight without persisting it', () => {
      const { sessionId, completedHat } = completeOneHat();
      const r = handleToolCall({
        action: 'revisit', sessionId, hat: completedHat,
        newInsight: 'ok fine',
      }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.pushback).toBe(true);
        expect(r.display).toContain('Challenge:');
      }

      const session = sm.get(sessionId);
      expect(session?.thoughts.get(completedHat as any)?.length).toBe(1);
    });

    it('rejects a revisit insight that is too similar to another completed hat', () => {
      const { sessionId } = completeAllHats();
      const r = handleToolCall({
        action: 'revisit', sessionId, hat: 'white',
        newInsight: 'Precomputed materialized sharding serverless paradigm shift. Eliminate relational storage entirely replacing event sourcing CQRS. Radical redesign removing constraints enabling breakthrough innovations beyond conventional wisdom. Globally distributed edge nodes unconventional topology inverting traditional request patterns.',
      }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.pushback).toBe(true);
      }

      const session = sm.get(sessionId);
      expect(session?.thoughts.get('white')?.length).toBe(1);
    });

    it('surfaces a rejected revisit in the visual state even when status is ready_to_synthesize', () => {
      const { sessionId } = completeAllHats();
      const r = handleToolCall({
        action: 'revisit', sessionId, hat: 'white',
        newInsight: 'ok fine',
      }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.pushback).toBe(true);
        expect(r.status).toBe('ready_to_synthesize');
        expect(r.visual.statusLine).toContain('Pushback');
        expect(r.display).toContain('Pushback');
      }
    });

    it('rejects revisit of a hat that is not completed', () => {
      const r1 = handleToolCall({ action: 'start', problemStatement: 'test problem statement here' }, sm);
      if (!isSuccess(r1)) throw new Error('start failed');
      const r = handleToolCall({
        action: 'revisit', sessionId: r1.sessionId, hat: 'blue',
        newInsight: 'test',
      }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_HAT');
    });

    it('allows revisiting a completed hat while ready_to_synthesize and replays transition prompt', () => {
      const { sessionId } = completeAllHats();
      const r = handleToolCall({
        action: 'revisit',
        sessionId,
        hat: 'white',
        newInsight: 'A late factual note significantly changes our confidence level because caching layer misconfiguration silently doubles query volume during traffic spikes across regional replica shards nobody had instrumented before this review uncovered the gap.',
      }, sm);

      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.status).toBe('ready_to_synthesize');
        expect(r.currentHat).toBeNull();
        expect(r.challenge).toContain('Call synthesize');
        expect(r.display).toContain('Ready to synthesize');
      }
    });
  });

  describe('synthesize action', () => {
    it('rejects synthesize when hats are not complete', () => {
      const r1 = handleToolCall({ action: 'start', problemStatement: 'test problem' }, sm);
      if (!isSuccess(r1)) throw new Error('start failed');
      const r = handleToolCall({ action: 'synthesize', sessionId: r1.sessionId }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });

    it('returns visible synthesis state with tensions', () => {
      const { sessionId } = completeAllHats();
      const r = handleToolCall({ action: 'synthesize', sessionId }, sm);

      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.status).toBe('synthesizing');
        expect(r.visual.statusLine).toContain('Synthesizing');
        expect(r.display).toContain('Tensions:');
      }
    });
  });

  describe('complete action', () => {
    it('rejects complete before synthesize', () => {
      const r1 = handleToolCall({ action: 'start', problemStatement: 'test problem' }, sm);
      if (!isSuccess(r1)) throw new Error('start failed');
      const r = handleToolCall({
        action: 'complete', sessionId: r1.sessionId,
        synthesis: 'my synthesis',
      }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
    });

    it('returns visible complete state', () => {
      const { sessionId } = completeAllHats();
      const synthesize = handleToolCall({ action: 'synthesize', sessionId }, sm);
      expect(isSuccess(synthesize)).toBe(true);

      const premortem = handleToolCall({
        action: 'premortem',
        sessionId,
        failureAnalysis: 'This plan failed because we optimized the database layer while ignoring the application serialization overhead that dominated total response time in production across every customer facing endpoint we monitored.',
      }, sm);
      expect(isSuccess(premortem)).toBe(true);

      const r = handleToolCall({
        action: 'complete',
        sessionId,
        synthesis: 'Integrate the strongest factual constraints with the highest-upside opportunity.',
        claims: [{ claim: 'Database latency dominates response time', sourceHat: 'white' as const, falsifiable: true, status: 'unchecked' as const }],
      }, sm);

      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) {
        expect(r.status).toBe('complete');
        expect(r.visual.statusLine).toContain('Complete');
        expect(r.display).toContain('Complete');
        expect(r.display).toContain('Final synthesis captured');
      }
    });
  });

  describe('premortem action', () => {
    it('rejects when status is not synthesizing', () => {
      const sm = new SessionManager();
      const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
      const result = handleToolCall({ action: 'premortem', sessionId: start.sessionId, failureAnalysis: 'The optimization approach failed because we targeted the wrong bottleneck and measured the wrong metrics throughout the entire process' }, sm);
      expect('error' in result).toBe(true);
    });

    it('rejects empty failureAnalysis', () => {
      const sm = new SessionManager();
      const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
      const result = handleToolCall({ action: 'premortem', sessionId: start.sessionId, failureAnalysis: '' }, sm);
      expect('error' in result).toBe(true);
    });

    it('rejects too-short failureAnalysis', () => {
      const sm = new SessionManager();
      // Drive session to synthesizing status
      const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
      const sid = start.sessionId;
      const thoughts = [
        'Database queries execute slowly P95 latency 800ms measured. Cache miss rate 95 percent. CPU utilization 20 percent. Memory consumption stable. Network bandwidth underutilized. Query count peaks 500 per second. Profiling instrumentation absent revealing unknown bottlenecks.',
        'Catastrophic failure risk exists if database crashes under load. Single vulnerability exposes entire system. Vendor lock-in creates budget overrun danger. Rollback strategy absent leaving teams stranded. Downstream integrations breaking threatens stability. Deployment window too narrow increasing incident probability.',
        'Anxious frustrated burned exhausted firefighting midnight incidents morale collapsing.',
        'Precomputed materialized sharding serverless paradigm shift. Eliminate relational storage entirely replacing event sourcing CQRS. Radical redesign removing constraints enabling breakthrough innovations beyond conventional wisdom. Globally distributed edge nodes unconventional topology inverting traditional request patterns.',
        'Competitive advantage emerges faster response customer satisfaction scores improving retention rates increasing revenue uplift conversion benchmark. Market leadership strengthens industry recognition investor confidence grows valuation higher exit partnership ecosystem flourishing.',
        'Retrospective sprint velocity declining ceremony facilitation consensus prioritization coordination stakeholder alignment iterate methodology governance framework.',
      ];
      for (const thought of thoughts) {
        handleToolCall({ action: 'think', sessionId: sid, thought }, sm);
      }
      handleToolCall({ action: 'synthesize', sessionId: sid }, sm);
      const result = handleToolCall({ action: 'premortem', sessionId: sid, failureAnalysis: 'it failed' }, sm);
      expect('error' in result).toBe(true);
      if ('error' in result) expect(result.message).toContain('too short');
    });

    it('succeeds and transitions to premortem status', () => {
      const sm = new SessionManager();
      const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
      const sid = start.sessionId;
      const thoughts = [
        'Database queries execute slowly P95 latency 800ms measured. Cache miss rate 95 percent. CPU utilization 20 percent. Memory consumption stable. Network bandwidth underutilized. Query count peaks 500 per second. Profiling instrumentation absent revealing unknown bottlenecks.',
        'Catastrophic failure risk exists if database crashes under load. Single vulnerability exposes entire system. Vendor lock-in creates budget overrun danger. Rollback strategy absent leaving teams stranded. Downstream integrations breaking threatens stability. Deployment window too narrow increasing incident probability.',
        'Anxious frustrated burned exhausted firefighting midnight incidents morale collapsing.',
        'Precomputed materialized sharding serverless paradigm shift. Eliminate relational storage entirely replacing event sourcing CQRS. Radical redesign removing constraints enabling breakthrough innovations beyond conventional wisdom. Globally distributed edge nodes unconventional topology inverting traditional request patterns.',
        'Competitive advantage emerges faster response customer satisfaction scores improving retention rates increasing revenue uplift conversion benchmark. Market leadership strengthens industry recognition investor confidence grows valuation higher exit partnership ecosystem flourishing.',
        'Retrospective sprint velocity declining ceremony facilitation consensus prioritization coordination stakeholder alignment iterate methodology governance framework.',
      ];
      for (const thought of thoughts) {
        handleToolCall({ action: 'think', sessionId: sid, thought }, sm);
      }
      handleToolCall({ action: 'synthesize', sessionId: sid }, sm);
      const result = handleToolCall({
        action: 'premortem',
        sessionId: sid,
        failureAnalysis: 'The optimization failed because we focused exclusively on database latency without profiling the application layer serialization overhead which consumed seventy percent of total response time across every staging benchmark we measured'
      }, sm) as SuccessResponse;
      expect(result.status).toBe('premortem');
      expect(result.challenge).toContain('status');
      expect(result.challenge).toContain('evidence');
      expect(result.challenge).toContain('method');
    });
  });

  describe('complete action with claims', () => {
    function driveToPremortem(sm: SessionManager): string {
      const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
      const sid = start.sessionId;
      const thoughts = [
        'Database queries execute slowly P95 latency 800ms measured. Cache miss rate 95 percent. CPU utilization 20 percent. Memory consumption stable. Network bandwidth underutilized. Query count peaks 500 per second. Profiling instrumentation absent revealing unknown bottlenecks.',
        'Catastrophic failure risk exists if database crashes under load. Single vulnerability exposes entire system. Vendor lock-in creates budget overrun danger. Rollback strategy absent leaving teams stranded. Downstream integrations breaking threatens stability. Deployment window too narrow increasing incident probability.',
        'Anxious frustrated burned exhausted firefighting midnight incidents morale collapsing.',
        'Precomputed materialized sharding serverless paradigm shift. Eliminate relational storage entirely replacing event sourcing CQRS. Radical redesign removing constraints enabling breakthrough innovations beyond conventional wisdom. Globally distributed edge nodes unconventional topology inverting traditional request patterns.',
        'Competitive advantage emerges faster response customer satisfaction scores improving retention rates increasing revenue uplift conversion benchmark. Market leadership strengthens industry recognition investor confidence grows valuation higher exit partnership ecosystem flourishing.',
        'Retrospective sprint velocity declining ceremony facilitation consensus prioritization coordination stakeholder alignment iterate methodology governance framework.',
      ];
      for (const thought of thoughts) {
        handleToolCall({ action: 'think', sessionId: sid, thought }, sm);
      }
      handleToolCall({ action: 'synthesize', sessionId: sid }, sm);
      handleToolCall({
        action: 'premortem',
        sessionId: sid,
        failureAnalysis: 'The optimization failed because we focused exclusively on database latency without profiling the application layer serialization overhead which consumed seventy percent of total response time across every staging benchmark we measured'
      }, sm);
      return sid;
    }

    it('rejects complete when status is synthesizing (must go through premortem)', () => {
      const sm = new SessionManager();
      const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
      const sid = start.sessionId;
      const thoughts = [
        'Database queries execute slowly P95 latency 800ms measured. Cache miss rate 95 percent. CPU utilization 20 percent. Memory consumption stable. Network bandwidth underutilized. Query count peaks 500 per second. Profiling instrumentation absent revealing unknown bottlenecks.',
        'Catastrophic failure risk exists if database crashes under load. Single vulnerability exposes entire system. Vendor lock-in creates budget overrun danger. Rollback strategy absent leaving teams stranded. Downstream integrations breaking threatens stability. Deployment window too narrow increasing incident probability.',
        'Anxious frustrated burned exhausted firefighting midnight incidents morale collapsing.',
        'Precomputed materialized sharding serverless paradigm shift. Eliminate relational storage entirely replacing event sourcing CQRS. Radical redesign removing constraints enabling breakthrough innovations beyond conventional wisdom. Globally distributed edge nodes unconventional topology inverting traditional request patterns.',
        'Competitive advantage emerges faster response customer satisfaction scores improving retention rates increasing revenue uplift conversion benchmark. Market leadership strengthens industry recognition investor confidence grows valuation higher exit partnership ecosystem flourishing.',
        'Retrospective sprint velocity declining ceremony facilitation consensus prioritization coordination stakeholder alignment iterate methodology governance framework.',
      ];
      for (const thought of thoughts) {
        handleToolCall({ action: 'think', sessionId: sid, thought }, sm);
      }
      handleToolCall({ action: 'synthesize', sessionId: sid }, sm);
      const result = handleToolCall({
        action: 'complete',
        sessionId: sid,
        synthesis: 'Final synthesis text',
        claims: [{ claim: 'test claim', sourceHat: 'white' as const, falsifiable: true, status: 'unchecked' as const }],
      }, sm);
      expect('error' in result).toBe(true);
    });

    it('rejects complete with empty claims array', () => {
      const sm = new SessionManager();
      const sid = driveToPremortem(sm);
      const result = handleToolCall({
        action: 'complete',
        sessionId: sid,
        synthesis: 'Final synthesis text',
        claims: [],
      }, sm);
      expect('error' in result).toBe(true);
    });

    it('rejects complete with invalid sourceHat in claim', () => {
      const sm = new SessionManager();
      const sid = driveToPremortem(sm);
      const result = handleToolCall({
        action: 'complete',
        sessionId: sid,
        synthesis: 'Final synthesis text',
        claims: [{ claim: 'test', sourceHat: 'purple' as any, falsifiable: true, status: 'unchecked' as const }],
      }, sm);
      expect('error' in result).toBe(true);
    });

    it('succeeds with valid claims and produces correct summary', () => {
      const sm = new SessionManager();
      const sid = driveToPremortem(sm);
      const claims = [
        { claim: 'Database latency is the primary bottleneck', sourceHat: 'white' as const, falsifiable: true, status: 'unchecked' as const },
        { claim: 'Event sourcing will improve throughput', sourceHat: 'green' as const, falsifiable: true, status: 'unchecked' as const },
        { claim: 'Team morale is suffering from performance issues', sourceHat: 'red' as const, falsifiable: false, status: 'unchecked' as const },
      ];
      const result = handleToolCall({
        action: 'complete',
        sessionId: sid,
        synthesis: 'Migrate to event sourcing architecture with phased rollout',
        claims,
      }, sm) as SuccessResponse;
      expect(result.status).toBe('complete');
      expect(result.summary).toBeDefined();
      expect(result.summary!.failureAnalysis).toContain('serialization overhead');
      expect(result.summary!.verificationManifest).toHaveLength(3);
      expect(result.summary!.epistemicNotice).toContain('3 claims');
      expect(result.summary!.epistemicNotice).toContain('0 marked with verification statuses');
      expect(result.summary!.epistemicNotice).toContain('3 unchecked');
    });
  });

  describe('extended claim verification', () => {
    function driveToPremortem(sm: SessionManager): string {
      const start = handleToolCall({ action: 'start', problemStatement: 'How do we optimize performance?' }, sm) as SuccessResponse;
      const sid = start.sessionId;
      const thoughts = [
        'Database queries execute slowly P95 latency 800ms measured. Cache miss rate 95 percent. CPU utilization 20 percent. Memory consumption stable. Network bandwidth underutilized. Query count peaks 500 per second. Profiling instrumentation absent revealing unknown bottlenecks.',
        'Catastrophic failure risk exists if database crashes under load. Single vulnerability exposes entire system. Vendor lock-in creates budget overrun danger. Rollback strategy absent leaving teams stranded. Downstream integrations breaking threatens stability. Deployment window too narrow increasing incident probability.',
        'Anxious frustrated burned exhausted firefighting midnight incidents morale collapsing.',
        'Precomputed materialized sharding serverless paradigm shift. Eliminate relational storage entirely replacing event sourcing CQRS. Radical redesign removing constraints enabling breakthrough innovations beyond conventional wisdom. Globally distributed edge nodes unconventional topology inverting traditional request patterns.',
        'Competitive advantage emerges faster response customer satisfaction scores improving retention rates increasing revenue uplift conversion benchmark. Market leadership strengthens industry recognition investor confidence grows valuation higher exit partnership ecosystem flourishing.',
        'Retrospective sprint velocity declining ceremony facilitation consensus prioritization coordination stakeholder alignment iterate methodology governance framework.',
      ];
      for (const thought of thoughts) {
        handleToolCall({ action: 'think', sessionId: sid, thought }, sm);
      }
      handleToolCall({ action: 'synthesize', sessionId: sid }, sm);
      handleToolCall({
        action: 'premortem',
        sessionId: sid,
        failureAnalysis: 'The optimization failed because we focused exclusively on database latency without profiling the application layer serialization overhead which consumed seventy percent of total response time across every staging benchmark we measured'
      }, sm);
      return sid;
    }

    it('rejects claim without status field', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true } as any],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('status');
    });

    it('rejects claim with invalid status', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'bogus' as any }],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('status');
    });

    it('rejects externally_sourced claim without evidence', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'externally_sourced' as const }],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('evidence');
    });

    it('rejects experimentally_checked claim without method', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'experimentally_checked' as const, evidence: 'test results' }],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('method');
    });

    it('rejects mathematically_verified claim without method', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'mathematically_verified' as const, evidence: 'proof' }],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('method');
    });

    it('rejects falsified claim without evidence', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'falsified' as const }],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('evidence');
    });

    it('rejects falsified claim without method', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'falsified' as const, evidence: 'counter-example found' }],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('method');
    });

    it('rejects evidence-requiring status with empty evidence string', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'externally_sourced' as const, evidence: '  ' }],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('evidence');
    });

    it('rejects method-requiring status with empty method string', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'experimentally_checked' as const, evidence: 'test results', method: '  ' }],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('method');
    });

    it('accepts unchecked claim without evidence or method', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'unchecked' as const }],
      }, sm2);
      expect(isSuccess(result)).toBe(true);
    });

    it('accepts needs_evidence claim without evidence or method', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'needs_evidence' as const }],
      }, sm2);
      expect(isSuccess(result)).toBe(true);
    });

    it('accepts externally_sourced claim with evidence', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Latency is 450ms p99', sourceHat: 'white' as const, falsifiable: true, status: 'externally_sourced' as const, evidence: 'Datadog APM dashboard, 2026-06-30' }],
      }, sm2);
      expect(isSuccess(result)).toBe(true);
    });

    it('accepts experimentally_checked claim with evidence and method', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Cache hit rate improves to 95%', sourceHat: 'white' as const, falsifiable: true, status: 'experimentally_checked' as const, evidence: 'A/B test results show 94.7% hit rate', method: 'Controlled A/B test over 7 days' }],
      }, sm2);
      expect(isSuccess(result)).toBe(true);
    });

    it('accepts mathematically_verified claim with evidence and method', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Amortized complexity is O(log n)', sourceHat: 'white' as const, falsifiable: true, status: 'mathematically_verified' as const, evidence: 'Formal proof via recurrence relation', method: 'Master theorem application' }],
      }, sm2);
      expect(isSuccess(result)).toBe(true);
    });

    it('accepts falsified claim with evidence and method', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Single-threaded is faster', sourceHat: 'black' as const, falsifiable: true, status: 'falsified' as const, evidence: 'Benchmark shows 3x slower', method: 'Load test with 1000 concurrent users' }],
      }, sm2);
      expect(isSuccess(result)).toBe(true);
    });

    it('defaults confidence to low when not provided', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'unchecked' as const }],
      }, sm2) as SuccessResponse;
      expect(result.summary!.verificationManifest[0].confidence).toBe('low');
    });

    it('preserves explicit confidence value', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'externally_sourced' as const, evidence: 'Published paper', confidence: 'high' as const }],
      }, sm2) as SuccessResponse;
      expect(result.summary!.verificationManifest[0].confidence).toBe('high');
    });

    it('rejects invalid confidence value via direct handleToolCall', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Final synthesis',
        claims: [{ claim: 'Some claim', sourceHat: 'white' as const, falsifiable: true, status: 'unchecked' as const, confidence: 'bogus' as any }],
      }, sm2);
      expect(isError(result)).toBe(true);
      if (isError(result)) expect(result.message).toContain('confidence');
    });

    it('produces correct summary counts for mixed claim statuses', () => {
      const sm2 = new SessionManager();
      const sid = driveToPremortem(sm2);
      const claims = [
        { claim: 'Latency is 450ms', sourceHat: 'white' as const, falsifiable: true, status: 'externally_sourced' as const, evidence: 'APM dashboard' },
        { claim: 'Cache improves throughput', sourceHat: 'green' as const, falsifiable: true, status: 'experimentally_checked' as const, evidence: 'A/B test', method: 'Controlled experiment' },
        { claim: 'Single-thread is faster', sourceHat: 'black' as const, falsifiable: true, status: 'falsified' as const, evidence: 'Benchmark disproves', method: 'Load test' },
        { claim: 'Team morale is low', sourceHat: 'red' as const, falsifiable: false, status: 'unchecked' as const },
        { claim: 'Budget allows migration', sourceHat: 'yellow' as const, falsifiable: true, status: 'needs_evidence' as const },
      ];
      const result = handleToolCall({
        action: 'complete', sessionId: sid,
        synthesis: 'Migrate with phased rollout',
        claims,
      }, sm2) as SuccessResponse;

      const notice = result.summary!.epistemicNotice;
      expect(notice).toContain('5 claims');
      expect(notice).toContain('2 marked with verification statuses');
      expect(notice).toContain('1 marked as falsified');
      expect(notice).toContain('2 unchecked');
      expect(notice).toContain('0 claims independently verified by this tool');
      expect(notice).toContain('falsifiable but not verified');
    });
  });

  describe('expired sessions', () => {
    it('returns SESSION_EXPIRED for expired sessions', () => {
      const shortTtl = new SessionManager(0);
      const start = handleToolCall({ action: 'start', problemStatement: 'test problem' }, shortTtl);
      if (!isSuccess(start)) throw new Error('start failed');

      const r = handleToolCall({ action: 'think', sessionId: start.sessionId, thought: 'valid thought text here' }, shortTtl);

      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('SESSION_EXPIRED');
    });
  });
});
