import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { createClient, type RedisClientType } from 'redis';
import { SystemClock } from '../src/adapters/clock/SystemClock.js';
import { InMemoryDatabase } from '../src/adapters/memory/InMemoryDatabase.js';
import { InMemoryLoginAttemptRepository } from '../src/adapters/memory/InMemoryLoginAttemptStore.js';
import { RedisChallengeStore } from '../src/adapters/redis/RedisChallengeStore.js';
import { RedisSessionStore } from '../src/adapters/redis/RedisSessionStore.js';
import { VerifyTwoFactorCode } from '../src/application/commands/VerifyTwoFactorCode.js';

async function main() {
  const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6379';
  const redis = createClient({ url: redisUrl }) as RedisClientType;
  await redis.connect();

  try {
    const challengeStore = new RedisChallengeStore(redis);
    const sessionStore = new RedisSessionStore(redis);
    const attempts = new InMemoryLoginAttemptRepository(new InMemoryDatabase());
    const verifyTwoFactor = new VerifyTwoFactorCode(
      challengeStore,
      sessionStore,
      attempts,
      new SystemClock(),
      1800,
      5,
    );

    const challengeId = randomUUID();
    await challengeStore.save(
      {
        challengeId,
        email: 'concorrencia@ifrs.edu.br',
        name: 'Teste Concorrência',
        code: '999888',
        expiresAtMs: Date.now() + 60_000,
      },
      60,
    );

    console.log(`Disparando 2 verificações simultâneas para challengeId=${challengeId}...`);
    const results = await Promise.allSettled([
      verifyTwoFactor.execute({ challengeId, code: '999888' }),
      verifyTwoFactor.execute({ challengeId, code: '999888' }),
    ]);

    results.forEach((r, idx) => {
      if (r.status === 'fulfilled') {
        console.log(`Requisição #${idx + 1}: SUCESSO -> token=${r.value.token}`);
      } else {
        console.log(`Requisição #${idx + 1}: REJEITADA -> ${(r.reason as Error).message}`);
      }
    });
  } finally {
    await redis.quit();
  }
}

main();