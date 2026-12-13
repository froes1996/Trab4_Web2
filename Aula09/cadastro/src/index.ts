import 'dotenv/config';
import { createClient, type RedisClientType } from 'redis';
import { z } from 'zod';
import { SystemClock } from './adapters/clock/SystemClock.js';
import { RandomCodeGenerator } from './adapters/code/RandomCodeGenerator.js';
import { ConsoleEmailSender } from './adapters/email/ConsoleEmailSender.js';
import { NodemailerEmailSender } from './adapters/email/NodemailerEmailSender.js';
import { createApp } from './adapters/http/createApp.js';
import { InMemoryDatabase } from './adapters/memory/InMemoryDatabase.js';
import {
  InMemoryLoginAttemptQueries,
  InMemoryLoginAttemptRepository,
} from './adapters/memory/InMemoryLoginAttemptStore.js';
import { InMemoryUserQueries } from './adapters/memory/InMemoryUserQueries.js';
import { InMemoryUserRepository } from './adapters/memory/InMemoryUserRepository.js';
import { RedisChallengeStore } from './adapters/redis/RedisChallengeStore.js';
import { RedisSessionStore } from './adapters/redis/RedisSessionStore.js';
import { BcryptPasswordHasher } from './adapters/security/BcryptPasswordHasher.js';
import { LoginUser } from './application/commands/LoginUser.js';
import { RegisterUser } from './application/commands/RegisterUser.js';
import { VerifyTwoFactorCode } from './application/commands/VerifyTwoFactorCode.js';
import { VerifyUser } from './application/commands/VerifyUser.js';
import type { EmailSender } from './application/ports/EmailSender.js';
import { GetCurrentUser } from './application/queries/GetCurrentUser.js';
import { ListLoginAttempts } from './application/queries/ListLoginAttempts.js';
import { ListUsers } from './application/queries/ListUsers.js';
import { loadConfig, type AppConfig } from './config.js';

z.config(z.locales.pt());

const config = loadConfig(process.env);

function createEmailSender(email: AppConfig['email']): EmailSender {
  if (email.strategy === 'nodemailer') {
    return new NodemailerEmailSender(email.smtp);
  }
  return new ConsoleEmailSender();
}

async function bootstrap() {
  const redis = createClient({ url: config.redisUrl }) as RedisClientType;
  redis.on('error', (err) => console.error('Erro no cliente Redis:', err));
  await redis.connect();

  const db = new InMemoryDatabase();
  const userRepository = new InMemoryUserRepository(db);
  const userQueries = new InMemoryUserQueries(db);
  const attemptRepository = new InMemoryLoginAttemptRepository(db);
  const attemptQueries = new InMemoryLoginAttemptQueries(db);

  const emailSender = createEmailSender(config.email);
  const codeGenerator = new RandomCodeGenerator();
  const passwordHasher = new BcryptPasswordHasher();
  const clock = new SystemClock();

  const challengeStore = new RedisChallengeStore(redis);
  const sessionStore = new RedisSessionStore(redis);

  const registerUser = new RegisterUser(userRepository, emailSender, codeGenerator, passwordHasher);
  const verifyUser = new VerifyUser(userRepository);
  const listUsers = new ListUsers(userQueries);

  const loginUser = new LoginUser(
    userRepository,
    passwordHasher,
    codeGenerator,
    challengeStore,
    emailSender,
    attemptRepository,
    clock,
    config.twoFactorTtlSeconds,
  );
  const verifyTwoFactor = new VerifyTwoFactorCode(
    challengeStore,
    sessionStore,
    attemptRepository,
    clock,
    config.sessionTtlSeconds,
    config.maxCodeAttempts,
  );
  const listAttempts = new ListLoginAttempts(attemptQueries);
  const getCurrentUser = new GetCurrentUser(sessionStore);

  const app = createApp({
    registerUser,
    verifyUser,
    listUsers,
    loginUser,
    verifyTwoFactor,
    listAttempts,
    getCurrentUser,
  });

  app.listen(config.port, () => {
    console.log(
      `Cadastro + 2FA rodando em http://localhost:${config.port} (e-mail: ${emailSender.constructor.name}, redis: ${config.redisUrl})`,
    );
  });
}

bootstrap().catch((err) => {
  console.error('Falha ao iniciar a aplicação:', err);
  process.exit(1);
});