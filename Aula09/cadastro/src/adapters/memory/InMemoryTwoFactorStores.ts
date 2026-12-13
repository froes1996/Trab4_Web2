import type { ChallengeStore, TwoFactorChallenge } from '../../application/ports/ChallengeStore.js';
import type { Clock } from '../../application/ports/Clock.js';
import type { SessionStore, UserSession } from '../../application/ports/SessionStore.js';

export class InMemoryChallengeStore implements ChallengeStore {
  private readonly challenges = new Map<string, { data: TwoFactorChallenge; expiresAtMs: number }>();
  private readonly attempts = new Map<string, { count: number; expiresAtMs: number }>();

  constructor(private readonly clock: Clock) {}

  async save(challenge: TwoFactorChallenge, ttlSeconds: number): Promise<void> {
    const expiresAtMs = this.clock.now().getTime() + ttlSeconds * 1000;
    this.challenges.set(challenge.challengeId, { data: challenge, expiresAtMs });
    if (!this.attempts.has(challenge.challengeId)) {
      this.attempts.set(challenge.challengeId, { count: 0, expiresAtMs });
    }
  }

  async incrementAttempts(challengeId: string): Promise<number | null> {
    const now = this.clock.now().getTime();
    const challengeEntry = this.challenges.get(challengeId);
    if (!challengeEntry || now >= challengeEntry.expiresAtMs) {
      this.challenges.delete(challengeId);
      this.attempts.delete(challengeId);
      return null;
    }
    const current = this.attempts.get(challengeId) ?? { count: 0, expiresAtMs: challengeEntry.expiresAtMs };
    current.count += 1;
    this.attempts.set(challengeId, current);
    return current.count;
  }

  async invalidate(challengeId: string): Promise<void> {
    this.challenges.delete(challengeId);
    this.attempts.delete(challengeId);
  }

  async consume(challengeId: string): Promise<TwoFactorChallenge | null> {
    const entry = this.challenges.get(challengeId);
    if (!entry) return null;
    this.challenges.delete(challengeId);
    if (this.clock.now().getTime() >= entry.expiresAtMs) {
      return null;
    }
    return entry.data;
  }
}

export class InMemorySessionStore implements SessionStore {
  private readonly sessions = new Map<string, { session: UserSession; expiresAtMs: number }>();

  constructor(private readonly clock: Clock) {}

  async create(session: UserSession, ttlSeconds: number): Promise<void> {
    this.sessions.set(session.token, {
      session,
      expiresAtMs: this.clock.now().getTime() + ttlSeconds * 1000,
    });
  }

  async findByToken(token: string): Promise<UserSession | null> {
    const entry = this.sessions.get(token);
    if (!entry) return null;
    if (this.clock.now().getTime() >= entry.expiresAtMs) {
      this.sessions.delete(token);
      return null;
    }
    return entry.session;
  }
}