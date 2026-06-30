import { v4 as uuidv4 } from 'uuid';
import type { Hat, ProblemCategory, Session } from './hats/types.js';

export class SessionManager {
  private sessions = new Map<string, Session>();
  private ttlMs: number;

  constructor(ttlMs: number = 3600000) {
    this.ttlMs = ttlMs;
  }

  create(problemStatement: string, category: ProblemCategory, hatOrder: Hat[]): Session {
    const session: Session = {
      id: uuidv4(),
      problemStatement,
      problemCategory: category,
      hatOrder: [...hatOrder],
      currentHatIndex: 0,
      thoughts: new Map(),
      provocationsUsed: new Map(),
      activeChallenge: null,
      wordSets: new Map(),
      similarities: new Map(),
      tensions: [],
      synthesis: null,
      failureAnalysis: null,
      claims: [],
      status: 'in_progress',
      createdAt: new Date(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  get(sessionId: string): Session | null {
    return this.getWithStatus(sessionId).session;
  }

  getWithStatus(sessionId: string): { session: Session | null; expired: boolean } {
    const session = this.sessions.get(sessionId);
    if (!session) return { session: null, expired: false };
    if (Date.now() - session.createdAt.getTime() >= this.ttlMs) {
      this.sessions.delete(sessionId);
      return { session: null, expired: true };
    }
    return { session, expired: false };
  }

  cleanup(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (now - session.createdAt.getTime() >= this.ttlMs) {
        this.sessions.delete(id);
      }
    }
  }
}
