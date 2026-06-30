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
      status: 'in_progress',
      createdAt: new Date(),
    };
    this.sessions.set(session.id, session);
    return session;
  }

  get(sessionId: string): Session | null {
    const session = this.sessions.get(sessionId);
    if (!session) return null;
    if (Date.now() - session.createdAt.getTime() >= this.ttlMs) {
      this.sessions.delete(sessionId);
      return null;
    }
    return session;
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
