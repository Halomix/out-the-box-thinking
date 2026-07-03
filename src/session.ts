import { v4 as uuidv4 } from 'uuid';
import type { Hat, ProblemCategory, Session } from './hats/types.js';

export class SessionManager {
  private sessions = new Map<string, Session>();
  private expiredSessionIds = new Set<string>();
  private ttlMs: number;
  private maxSessions: number;

  constructor(ttlMs: number = 3600000, maxSessions: number = 1000) {
    this.ttlMs = ttlMs;
    this.maxSessions = maxSessions;
  }

  create(problemStatement: string, category: ProblemCategory, hatOrder: Hat[]): Session {
    if (this.sessions.size >= this.maxSessions) {
      // Drop expired sessions first so a live session is only evicted when genuinely full.
      this.cleanup();
      if (this.sessions.size >= this.maxSessions) {
        const oldestId = this.sessions.keys().next().value;
        if (oldestId !== undefined) this.sessions.delete(oldestId);
      }
    }

    const session: Session = {
      id: uuidv4(),
      problemStatement,
      problemCategory: category,
      hatOrder: [...hatOrder],
      currentHatIndex: 0,
      thoughts: new Map(),
      provocationsUsed: new Map(),
      stimuliUsed: [],
      personasUsed: new Map(),
      activeChallenge: null,
      wordSets: new Map(),
      similarities: new Map(),
      tensions: [],
      synthesis: null,
      failureAnalysis: null,
      claims: [],
      status: 'in_progress',
      createdAt: new Date(),
      lastAccessedAt: new Date(),
    };
    this.expiredSessionIds.delete(session.id);
    this.sessions.set(session.id, session);
    return session;
  }

  get(sessionId: string): Session | null {
    return this.getWithStatus(sessionId).session;
  }

  getWithStatus(sessionId: string): { session: Session | null; expired: boolean } {
    const session = this.sessions.get(sessionId);
    if (!session) return { session: null, expired: this.expiredSessionIds.has(sessionId) };
    if (Date.now() - session.lastAccessedAt.getTime() >= this.ttlMs) {
      this.sessions.delete(sessionId);
      this.rememberExpired(sessionId);
      return { session: null, expired: true };
    }
    // Touch: refresh the idle-expiry clock and re-insert as most-recently-used,
    // protecting actively used sessions from both TTL expiry and LRU eviction.
    session.lastAccessedAt = new Date();
    this.sessions.delete(sessionId);
    this.sessions.set(sessionId, session);
    return { session, expired: false };
  }

  cleanup(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (now - session.lastAccessedAt.getTime() >= this.ttlMs) {
        this.sessions.delete(id);
        this.rememberExpired(id);
      }
    }
  }

  private rememberExpired(sessionId: string): void {
    this.expiredSessionIds.add(sessionId);
    while (this.expiredSessionIds.size > this.maxSessions) {
      const oldestId = this.expiredSessionIds.keys().next().value;
      if (oldestId === undefined) break;
      this.expiredSessionIds.delete(oldestId);
    }
  }
}
