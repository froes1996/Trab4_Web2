import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApp } from '../src/adapters/http/createApp.js';
import { InMemoryDatabase } from '../src/adapters/memory/InMemoryDatabase.js';
import {
  InMemoryLoginAttemptQueries,
  InMemoryLoginAttemptRepository,
} from '../src/adapters/memory/InMemoryLoginAttemptStore.js';
import {
  InMemoryChallengeStore,
  InMemorySessionStore,
} from '../src/adapters/memory/InMemoryTwoFactorStores.js';
import { InMemoryUserQueries } from '../src/adapters/memory/InMemoryUserQueries.js';
import { InMemoryUserRepository } from '../src/adapters/memory/InMemoryUserRepository.js';
import { BcryptPasswordHasher } from '../src/adapters/security/BcryptPasswordHasher.js';
import { LoginUser } from '../src/application/commands/LoginUser.js';
import { RegisterUser } from '../src/application/commands/RegisterUser.js';
import { VerifyTwoFactorCode } from '../src/application/commands/VerifyTwoFactorCode.js';
import { VerifyUser } from '../src/application/commands/VerifyUser.js';
import type { Clock } from '../src/application/ports/Clock.js';
import type { EmailSender } from '../src/application/ports/EmailSender.js';
import { GetCurrentUser } from '../src/application/queries/GetCurrentUser.js';
import { ListLoginAttempts } from '../src/application/queries/ListLoginAttempts.js';
import { ListUsers } from '../src/application/queries/ListUsers.js';
import {
  InvalidCredentialsError,
  InvalidOrExpiredChallengeError,
  TooManyCodeAttemptsError,
} from '../src/domain/errors.js';

class FakeClock implements Clock {
  private currentMs: number;
  constructor(startIso = '2026-12-02T12:00:00.000Z') {
    this.currentMs = new Date(startIso).getTime();
  }
  now(): Date {
    return new Date(this.currentMs);
  }
  advanceSeconds(seconds: number): void {
    this.currentMs += seconds * 1000;
  }
}

class SpyEmailSender implements EmailSender {
  verificationCodes: { email: string; code: string }[] = [];
  loginCodes: { email: string; code: string }[] = [];

  async sendVerificationCode(to: { email: string }, code: string): Promise<void> {
    this.verificationCodes.push({ email: to.email, code });
  }

  async sendLoginCode(to: { email: string }, code: string): Promise<void> {
    this.loginCodes.push({ email: to.email, code });
  }
}

function setup() {
  const clock = new FakeClock();
  const db = new InMemoryDatabase();
  const userRepository = new InMemoryUserRepository(db);
  const userQueries = new InMemoryUserQueries(db);
  const attemptRepo = new InMemoryLoginAttemptRepository(db);
  const attemptQueries = new InMemoryLoginAttemptQueries(db);
  const challengeStore = new InMemoryChallengeStore(clock);
  const sessionStore = new InMemorySessionStore(clock);
  const emailSender = new SpyEmailSender();
  const codeGenerator = { generate: () => '654321' };
  const passwordHasher = new BcryptPasswordHasher(4);

  const registerUser = new RegisterUser(userRepository, emailSender, codeGenerator, passwordHasher);
  const verifyUser = new VerifyUser(userRepository);
  const listUsers = new ListUsers(userQueries);
  const loginUser = new LoginUser(
    userRepository,
    passwordHasher,
    codeGenerator,
    challengeStore,
    emailSender,
    attemptRepo,
    clock,
    60,
  );
  const verifyTwoFactor = new VerifyTwoFactorCode(
    challengeStore,
    sessionStore,
    attemptRepo,
    clock,
    1800,
    5,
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

  return {
    clock,
    emailSender,
    registerUser,
    verifyUser,
    loginUser,
    verifyTwoFactor,
    listAttempts,
    getCurrentUser,
    app,
  };
}

test('login com credenciais corretas envia o código e devolve challengeId', async () => {
  const { registerUser, verifyUser, loginUser, emailSender } = setup();
  await registerUser.execute({ name: 'Ana', email: 'ana@ifrs.edu.br', password: 'Password123' });
  await verifyUser.execute({ email: 'ana@ifrs.edu.br', code: '654321' });

  const res = await loginUser.execute({ email: 'ana@ifrs.edu.br', password: 'Password123' });
  assert.ok(res.challengeId);
  assert.equal(res.expiresIn, 60);
  assert.deepEqual(emailSender.loginCodes, [{ email: 'ana@ifrs.edu.br', code: '654321' }]);
});

test('credenciais erradas e e-mail inexistente devolvem exatamente a mesma resposta', async () => {
  const { registerUser, verifyUser, loginUser } = setup();
  await registerUser.execute({ name: 'Ana', email: 'ana@ifrs.edu.br', password: 'Password123' });
  await verifyUser.execute({ email: 'ana@ifrs.edu.br', code: '654321' });

  let errWrongPass: unknown;
  let errNotFound: unknown;

  try {
    await loginUser.execute({ email: 'ana@ifrs.edu.br', password: 'WrongPassword' });
  } catch (e) {
    errWrongPass = e;
  }

  try {
    await loginUser.execute({ email: 'naoexiste@ifrs.edu.br', password: 'Password123' });
  } catch (e) {
    errNotFound = e;
  }

  assert.ok(errWrongPass instanceof InvalidCredentialsError);
  assert.ok(errNotFound instanceof InvalidCredentialsError);
  assert.equal((errWrongPass as Error).message, (errNotFound as Error).message);
});

test('código correto dentro do prazo devolve token e GET /me funciona com ele', async () => {
  const { registerUser, verifyUser, loginUser, verifyTwoFactor, getCurrentUser } = setup();
  await registerUser.execute({ name: 'Ana', email: 'ana@ifrs.edu.br', password: 'Password123' });
  await verifyUser.execute({ email: 'ana@ifrs.edu.br', code: '654321' });

  const { challengeId } = await loginUser.execute({ email: 'ana@ifrs.edu.br', password: 'Password123' });
  const { token, expiresIn } = await verifyTwoFactor.execute({ challengeId, code: '654321' });

  assert.ok(token);
  assert.equal(expiresIn, 1800);

  const me = await getCurrentUser.execute(token);
  assert.deepEqual(me, { name: 'Ana', email: 'ana@ifrs.edu.br' });
});

test('código usado depois de 60 segundos é rejeitado com relógio falso', async () => {
  const { clock, registerUser, verifyUser, loginUser, verifyTwoFactor } = setup();
  await registerUser.execute({ name: 'Ana', email: 'ana@ifrs.edu.br', password: 'Password123' });
  await verifyUser.execute({ email: 'ana@ifrs.edu.br', code: '654321' });

  const { challengeId } = await loginUser.execute({ email: 'ana@ifrs.edu.br', password: 'Password123' });
  clock.advanceSeconds(61);

  await assert.rejects(
    verifyTwoFactor.execute({ challengeId, code: '654321' }),
    InvalidOrExpiredChallengeError,
  );
});

test('o mesmo código não funciona duas vezes (uso único)', async () => {
  const { registerUser, verifyUser, loginUser, verifyTwoFactor } = setup();
  await registerUser.execute({ name: 'Ana', email: 'ana@ifrs.edu.br', password: 'Password123' });
  await verifyUser.execute({ email: 'ana@ifrs.edu.br', code: '654321' });

  const { challengeId } = await loginUser.execute({ email: 'ana@ifrs.edu.br', password: 'Password123' });
  await verifyTwoFactor.execute({ challengeId, code: '654321' });

  await assert.rejects(
    verifyTwoFactor.execute({ challengeId, code: '654321' }),
    InvalidOrExpiredChallengeError,
  );
});

test('a 6ª tentativa errada é bloqueada (TooManyCodeAttemptsError)', async () => {
  const { registerUser, verifyUser, loginUser, verifyTwoFactor } = setup();
  await registerUser.execute({ name: 'Ana', email: 'ana@ifrs.edu.br', password: 'Password123' });
  await verifyUser.execute({ email: 'ana@ifrs.edu.br', code: '654321' });

  const { challengeId } = await loginUser.execute({ email: 'ana@ifrs.edu.br', password: 'Password123' });

  for (let i = 1; i <= 5; i++) {
    await assert.rejects(
      verifyTwoFactor.execute({ challengeId, code: '000000' }),
      InvalidOrExpiredChallengeError,
    );
  }

  // 6ª tentativa dispara bloqueio (429) e invalida o desafio mesmo com código certo depois
  await assert.rejects(
    verifyTwoFactor.execute({ challengeId, code: '654321' }),
    TooManyCodeAttemptsError,
  );
});

test('CQRS: histórico de tentativas registra eventos e permite filtro/paginação', async () => {
  const { clock, registerUser, verifyUser, loginUser, verifyTwoFactor, listAttempts } = setup();
  await registerUser.execute({ name: 'Ana', email: 'ana@ifrs.edu.br', password: 'Password123' });
  await verifyUser.execute({ email: 'ana@ifrs.edu.br', code: '654321' });

  await assert.rejects(
    loginUser.execute({ email: 'ana@ifrs.edu.br', password: 'WrongPassword' }),
    InvalidCredentialsError,
  );
  clock.advanceSeconds(1);

  const { challengeId } = await loginUser.execute({ email: 'ana@ifrs.edu.br', password: 'Password123' });
  clock.advanceSeconds(1);

  await verifyTwoFactor.execute({ challengeId, code: '654321' });

  const page = await listAttempts.execute({ email: 'ana@ifrs.edu.br', page: 1, pageSize: 10 });
  assert.equal(page.total, 3);
  assert.deepEqual(
    page.items.map((i) => i.status),
    ['SUCCESS', 'CODE_SENT', 'INVALID_CREDENTIALS'],
  );
});

test('HTTP + Zod: entradas mal formadas retornam 400 sem chegar ao caso de uso', async () => {
  const { app } = setup();
  const server = app.listen(0);
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://localhost:${port}`;

  try {
    // 1. Código com letras no 2FA -> 400
    const resCode = await fetch(`${baseUrl}/auth/2fa/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId: '11111111-1111-4111-8111-111111111111', code: '12a456' }),
    });
    assert.equal(resCode.status, 400);

    // 2. E-mail inválido no login -> 400
    const resEmail = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'email-invalido', password: 'Password123' }),
    });
    assert.equal(resEmail.status, 400);

    // 3. pageSize fora do limite em /auth/attempts -> 400
    const resPage = await fetch(`${baseUrl}/auth/attempts?pageSize=999`);
    assert.equal(resPage.status, 400);
  } finally {
    server.close();
  }
});