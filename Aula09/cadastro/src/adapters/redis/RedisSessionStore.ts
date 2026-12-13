import type { RedisClientType } from 'redis';
import type { SessionStore, UserSession } from '../../application/ports/SessionStore.js';

export class RedisSessionStore implements SessionStore {
  constructor(private readonly redis: RedisClientType) {}

  private key(token: string): string {
    return `session:${token}`;
  }

  async create(session: UserSession, ttlSeconds: number): Promise<void> {
    await this.redis.set(this.key(session.token), JSON.stringify(session), { EX: ttlSeconds });
  }

  async findByToken(token: string): Promise<UserSession | null> {
    const raw = await this.redis.get(this.key(token));
    if (!raw) return null;
    return JSON.parse(raw) as UserSession;
  }
}