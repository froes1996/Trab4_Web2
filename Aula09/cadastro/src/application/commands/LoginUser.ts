import { randomUUID } from 'node:crypto';
import { InvalidCredentialsError } from '../../domain/errors.js';
import type { ChallengeStore } from '../ports/ChallengeStore.js';
import type { Clock } from '../ports/Clock.js';
import type { CodeGenerator } from '../ports/CodeGenerator.js';
import type { EmailSender } from '../ports/EmailSender.js';
import type { LoginAttemptRepository } from '../ports/LoginAttemptRepository.js';
import type { PasswordHasher } from '../ports/PasswordHasher.js';
import type { UserRepository } from '../ports/UserRepository.js';

export interface LoginUserInput {
  email: string;
  password: string;
}

export class LoginUser {
  constructor(
    private readonly users: UserRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly codeGenerator: CodeGenerator,
    private readonly challengeStore: ChallengeStore,
    private readonly emailSender: EmailSender,
    private readonly attempts: LoginAttemptRepository,
    private readonly clock: Clock,
    private readonly ttlSeconds: number,
  ) {}

  async execute(input: LoginUserInput): Promise<{ challengeId: string; expiresIn: number }> {
    const normalizedEmail = input.email.trim().toLowerCase();
    const now = this.clock.now();
    const user = await this.users.findByEmail(normalizedEmail);

    const passwordMatches =
      user && user.passwordHash
        ? await this.passwordHasher.compare(input.password, user.passwordHash)
        : false;

    if (!user || !passwordMatches) {
      await this.attempts.record({
        email: normalizedEmail,
        status: 'INVALID_CREDENTIALS',
        occurredAt: now,
      });
      throw new InvalidCredentialsError();
    }

    if (!user.verified) {
      await this.attempts.record({
        email: normalizedEmail,
        status: 'UNVERIFIED_USER',
        occurredAt: now,
      });
      throw new InvalidCredentialsError();
    }

    const code = this.codeGenerator.generate();
    const challengeId = randomUUID();

    await this.challengeStore.save(
      {
        challengeId,
        email: user.email,
        name: user.name,
        code,
        expiresAtMs: now.getTime() + this.ttlSeconds * 1000,
      },
      this.ttlSeconds,
    );

    await this.emailSender.sendLoginCode({ name: user.name, email: user.email }, code);

    await this.attempts.record({
      email: user.email,
      status: 'CODE_SENT',
      occurredAt: now,
    });

    return { challengeId, expiresIn: this.ttlSeconds };
  }
}