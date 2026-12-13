import { randomUUID } from 'node:crypto';
import {
  InvalidOrExpiredChallengeError,
  TooManyCodeAttemptsError,
} from '../../domain/errors.js';
import type { ChallengeStore } from '../ports/ChallengeStore.js';
import type { Clock } from '../ports/Clock.js';
import type { LoginAttemptRepository } from '../ports/LoginAttemptRepository.js';
import type { SessionStore } from '../ports/SessionStore.js';

export interface VerifyTwoFactorInput {
  challengeId: string;
  code: string;
}

export class VerifyTwoFactorCode {
  constructor(
    private readonly challengeStore: ChallengeStore,
    private readonly sessionStore: SessionStore,
    private readonly attempts: LoginAttemptRepository,
    private readonly clock: Clock,
    private readonly sessionTtlSeconds: number,
    private readonly maxCodeAttempts: number,
  ) {}

  async execute(input: VerifyTwoFactorInput): Promise<{ token: string; expiresIn: number }> {
    const now = this.clock.now();

    const attemptCount = await this.challengeStore.incrementAttempts(input.challengeId);
    if (attemptCount === null) {
      await this.attempts.record({
        email: 'desconhecido',
        status: 'EXPIRED',
        occurredAt: now,
      });
      throw new InvalidOrExpiredChallengeError();
    }

    if (attemptCount > this.maxCodeAttempts) {
      await this.challengeStore.invalidate(input.challengeId);
      await this.attempts.record({
        email: 'desconhecido',
        status: 'BLOCKED',
        occurredAt: now,
      });
      throw new TooManyCodeAttemptsError();
    }

    const challenge = await this.challengeStore.consume(input.challengeId);
    if (!challenge) {
      await this.attempts.record({
        email: 'desconhecido',
        status: 'EXPIRED',
        occurredAt: now,
      });
      throw new InvalidOrExpiredChallengeError();
    }

    if (now.getTime() >= challenge.expiresAtMs) {
      await this.challengeStore.invalidate(input.challengeId);
      await this.attempts.record({
        email: challenge.email,
        status: 'EXPIRED',
        occurredAt: now,
      });
      throw new InvalidOrExpiredChallengeError();
    }

    if (input.code !== challenge.code) {
      const remainingSeconds = Math.max(1, Math.ceil((challenge.expiresAtMs - now.getTime()) / 1000));
      await this.challengeStore.save(challenge, remainingSeconds);
      await this.attempts.record({
        email: challenge.email,
        status: 'INVALID_CODE',
        occurredAt: now,
      });
      throw new InvalidOrExpiredChallengeError();
    }

    await this.challengeStore.invalidate(input.challengeId);

    const token = randomUUID();
    await this.sessionStore.create(
      {
        token,
        name: challenge.name,
        email: challenge.email,
      },
      this.sessionTtlSeconds,
    );

    await this.attempts.record({
      email: challenge.email,
      status: 'SUCCESS',
      occurredAt: now,
    });

    return { token, expiresIn: this.sessionTtlSeconds };
  }
}