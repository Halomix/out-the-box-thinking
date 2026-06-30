import { describe, it, expect, beforeEach } from 'vitest';
import { handleToolCall } from './tool.js';
import { SessionManager } from './session.js';
import type { ToolInput, ErrorResponse, SuccessResponse } from './hats/types.js';

function isError(r: any): r is ErrorResponse { return r.error === true; }
function isSuccess(r: any): r is SuccessResponse { return !('error' in r); }

describe('handleToolCall', () => {
  let sm: SessionManager;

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
      }
    });

    it('completes all hats and reaches ready_to_synthesize', () => {
      const sessionId = startSession();
      // Analytical category order: white, black, red, green, yellow, blue
      // Each thought uses domain vocabulary specific to that hat's perspective,
      // avoiding shared meta-language so Jaccard similarity stays below thresholds.
      const hatThoughts = [
        // white (min 20 tokens): factual data about the problem
        'Database queries execute slowly P95 latency 800ms measured. Cache miss rate 95 percent. CPU utilization 20 percent. Memory consumption stable. Network bandwidth underutilized. Query count peaks 500 per second. Profiling instrumentation absent revealing unknown bottlenecks.',
        // black (min 20 tokens): risks and failure modes
        'Catastrophic failure risk exists if database crashes under load. Single vulnerability exposes entire system. Vendor lock-in creates budget overrun danger. Rollback strategy absent leaving teams stranded. Downstream integrations breaking threatens stability. Deployment window too narrow increasing incident probability.',
        // red (min 5 tokens): gut feelings, no analysis
        'Anxious frustrated burned exhausted firefighting midnight incidents morale collapsing.',
        // green (min 20 tokens): wild creative alternatives
        'Precomputed materialized sharding serverless paradigm shift. Eliminate relational storage entirely replacing event sourcing CQRS. Radical redesign removing constraints enabling breakthrough innovations beyond conventional wisdom. Globally distributed edge nodes unconventional topology inverting traditional request patterns.',
        // yellow (min 20 tokens): opportunities and upsides
        'Competitive advantage emerges faster response customer satisfaction scores improving retention rates increasing revenue uplift conversion benchmark. Market leadership strengthens industry recognition investor confidence grows valuation higher exit partnership ecosystem flourishing.',
        // blue (min 10 tokens): process and meta reflection
        'Retrospective sprint velocity declining ceremony facilitation consensus prioritization coordination stakeholder alignment iterate methodology governance framework.',
      ];
      for (let i = 0; i < 6; i++) {
        const r = handleToolCall({
          action: 'think', sessionId,
          thought: hatThoughts[i],
        }, sm);
        expect(isSuccess(r)).toBe(true);
      }
      const session = sm.get(sessionId);
      expect(session?.status).toBe('ready_to_synthesize');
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
        newInsight: 'Actually I realized there is more to consider about caching.',
      }, sm);
      expect(isSuccess(r)).toBe(true);
      if (isSuccess(r)) expect(r.pushback).toBe(false);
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
  });

  describe('synthesize action', () => {
    it('rejects synthesize when hats are not complete', () => {
      const r1 = handleToolCall({ action: 'start', problemStatement: 'test problem' }, sm);
      if (!isSuccess(r1)) throw new Error('start failed');
      const r = handleToolCall({ action: 'synthesize', sessionId: r1.sessionId }, sm);
      expect(isError(r)).toBe(true);
      if (isError(r)) expect(r.code).toBe('INVALID_ACTION');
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
  });
});
