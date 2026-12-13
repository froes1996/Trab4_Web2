import type { RedisClientType } from 'redis';
import type { ChallengeStore, TwoFactorChallenge } from '../../application/ports/ChallengeStore.js';

export class RedisChallengeStore implements ChallengeStore {
  constructor(private readonly redis: RedisClientType) {}

  private challengeKey(challengeId: string): string {
    return `2fa:${challengeId}`;
  }

  private attemptsKey(challengeId: string): string {
    return `2fa:attempts:${challengeId}`;
  }

  async save(challenge: TwoFactorChallenge, ttlSeconds: number): Promise<void> {
    const cKey = this.challengeKey(challenge.challengeId);
    const aKey = this.attemptsKey(challenge.challengeId);

    await this.redis.set(cKey, JSON.stringify(challenge), { EX: ttlSeconds });
    await this.redis.set(aKey, '0', { EX: ttlSeconds, NX: true });
  }

  async incrementAttempts(challengeId: string): Promise<number | null> {
    const cKey = this.challengeKey(challengeId);
    const aKey = this.attemptsKey(challengeId);

    const ttl = await this.redis.ttl(cKey);
    if (ttl <= 0) {
      await this.redis.del(aKey);
      return null;
    }

    const count = await this.redis.incr(aKey);
    await this.redis.expire(aKey, ttl);
    return count;
  }

  async invalidate(challengeId: string): Promise<void> {
    await this.redis.del([this.challengeKey(challengeId), this.attemptsKey(challengeId)]);
  }

  async consume(challengeId: string): Promise<TwoFactorChallenge | null> {
    const raw = await this.redis.getDel(this.challengeKey(challengeId));
    if (!raw) return null;
    return JSON.parse(raw) as TwoFactorChallenge;
  }
}