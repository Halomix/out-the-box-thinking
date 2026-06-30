import { describe, it, expect, beforeEach } from 'vitest';
import { SessionManager } from './session.js';
import type { Hat } from './hats/types.js';

describe('SessionManager', () => {
  let manager: SessionManager;
  const hatOrder: Hat[] = ['white', 'black', 'red', 'green', 'yellow', 'blue'];

  beforeEach(() => {
    manager = new SessionManager(3600000); // 1 hour TTL
  });

  it('creates a session with correct initial state', () => {
    const session = manager.create('test problem', 'analytical', hatOrder);
    expect(session.id).toBeTruthy();
    expect(session.problemStatement).toBe('test problem');
    expect(session.problemCategory).toBe('analytical');
    expect(session.hatOrder).toEqual(hatOrder);
    expect(session.currentHatIndex).toBe(0);
    expect(session.status).toBe('in_progress');
    expect(session.activeChallenge).toBeNull();
    expect(session.synthesis).toBeNull();
    expect(session.thoughts.size).toBe(0);
    expect(session.provocationsUsed.size).toBe(0);
    expect(session.wordSets.size).toBe(0);
    expect(session.similarities.size).toBe(0);
    expect(session.tensions.length).toBe(0);
  });

  it('retrieves a session by id', () => {
    const session = manager.create('test', 'default', hatOrder);
    const retrieved = manager.get(session.id);
    expect(retrieved).toBe(session);
  });

  it('returns null for unknown session id', () => {
    expect(manager.get('nonexistent')).toBeNull();
  });

  it('returns null for expired session', () => {
    const shortTtl = new SessionManager(0);
    const session = shortTtl.create('test', 'default', hatOrder);
    expect(shortTtl.get(session.id)).toBeNull();
  });

  it('cleanup removes expired sessions', () => {
    const shortTtl = new SessionManager(0);
    const session1 = shortTtl.create('test1', 'default', hatOrder);
    const session2 = shortTtl.create('test2', 'default', hatOrder);
    shortTtl.cleanup();
    // After cleanup, all sessions should be gone
    expect(shortTtl.get(session1.id)).toBeNull();
    expect(shortTtl.get(session2.id)).toBeNull();
  });

  it('generates unique ids for each session', () => {
    const s1 = manager.create('test1', 'default', hatOrder);
    const s2 = manager.create('test2', 'default', hatOrder);
    expect(s1.id).not.toBe(s2.id);
  });
});
