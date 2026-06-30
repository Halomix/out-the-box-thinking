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
        thought: 'The key facts are that our database queries are slow and we have no caching layer. We know the P95 latency is 800ms. We are assuming the bottleneck is the database but have not profiled the application layer.',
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
      const longThought = 'This is a substantive response with enough unique words to pass both the minimum length check and the similarity check. Each hat response covers different ground with distinct vocabulary and different perspectives on the optimization challenge. ';
      for (let i = 0; i < 6; i++) {
        const suffix = ['facts and data analysis', 'gut feeling and instinct', 'risks and dangers', 'opportunities and upside', 'wild creative ideas', 'meta process reflection'][i];
        const r = handleToolCall({
          action: 'think', sessionId,
          thought: longThought + suffix + ' ' + `unique-token-hat-${i}-${Date.now()}`,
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
        thought: 'This is a substantive analysis with enough distinct words covering performance optimization bottlenecks and measurement strategies for the data pipeline.',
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
