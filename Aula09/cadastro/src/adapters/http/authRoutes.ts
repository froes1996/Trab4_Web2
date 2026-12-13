import { Router } from 'express';
import type { LoginUser } from '../../application/commands/LoginUser.js';
import type { VerifyTwoFactorCode } from '../../application/commands/VerifyTwoFactorCode.js';
import type { GetCurrentUser } from '../../application/queries/GetCurrentUser.js';
import type { ListLoginAttempts } from '../../application/queries/ListLoginAttempts.js';
import {
  listLoginAttemptsQuerySchema,
  loginUserSchema,
  verifyTwoFactorSchema,
} from './schemas.js';

export function createAuthRoutes(useCases: {
  loginUser: LoginUser;
  verifyTwoFactor: VerifyTwoFactorCode;
  listAttempts: ListLoginAttempts;
}): Router {
  const router = Router();

  router.post('/login', async (req, res) => {
    const input = loginUserSchema.parse(req.body);
    const result = await useCases.loginUser.execute(input);
    res.json(result);
  });

  router.post('/2fa/verify', async (req, res) => {
    const input = verifyTwoFactorSchema.parse(req.body);
    const result = await useCases.verifyTwoFactor.execute(input);
    res.json(result);
  });

  router.get('/attempts', async (req, res) => {
    const input = listLoginAttemptsQuerySchema.parse(req.query);
    res.json(await useCases.listAttempts.execute(input));
  });

  return router;
}

export function createMeRoute(getCurrentUser: GetCurrentUser): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
    const me = await getCurrentUser.execute(token);
    res.json(me);
  });

  return router;
}