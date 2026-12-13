import express, { type Express } from 'express';
import type { LoginUser } from '../../application/commands/LoginUser.js';
import type { RegisterUser } from '../../application/commands/RegisterUser.js';
import type { VerifyTwoFactorCode } from '../../application/commands/VerifyTwoFactorCode.js';
import type { VerifyUser } from '../../application/commands/VerifyUser.js';
import type { GetCurrentUser } from '../../application/queries/GetCurrentUser.js';
import type { ListLoginAttempts } from '../../application/queries/ListLoginAttempts.js';
import type { ListUsers } from '../../application/queries/ListUsers.js';
import { createAuthRoutes, createMeRoute } from './authRoutes.js';
import { errorHandler } from './errorHandler.js';
import { createUserRoutes } from './userRoutes.js';

export function createApp(useCases: {
  registerUser: RegisterUser;
  verifyUser: VerifyUser;
  listUsers: ListUsers;
  loginUser: LoginUser;
  verifyTwoFactor: VerifyTwoFactorCode;
  listAttempts: ListLoginAttempts;
  getCurrentUser: GetCurrentUser;
}): Express {
  const app = express();
  app.use(express.json());

  app.use('/users', createUserRoutes(useCases));
  app.use('/auth', createAuthRoutes(useCases));
  app.use('/me', createMeRoute(useCases.getCurrentUser));

  app.use(errorHandler);
  return app;
}