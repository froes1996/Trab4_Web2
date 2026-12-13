import { z } from 'zod';
import type { LoginUserInput } from '../../application/commands/LoginUser.js';
import type { RegisterUserInput } from '../../application/commands/RegisterUser.js';
import type { VerifyTwoFactorInput } from '../../application/commands/VerifyTwoFactorCode.js';
import type { VerifyUserInput } from '../../application/commands/VerifyUser.js';
import type { ListLoginAttemptsInput } from '../../application/queries/ListLoginAttempts.js';
import type { ListUsersInput } from '../../application/queries/ListUsers.js';

export const registerUserSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.email().max(254),
  password: z.string().min(8, 'A senha deve ter pelo menos 8 caracteres').max(128),
}) satisfies z.ZodType<RegisterUserInput>;

export const verifyUserSchema = z.object({
  email: z.email(),
  code: z.string().regex(/^\d{6}$/, 'O código deve ter 6 dígitos'),
}) satisfies z.ZodType<VerifyUserInput>;

export const listUsersQuerySchema = z.object({
  verified: z.stringbool().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
}) satisfies z.ZodType<ListUsersInput>;

export const loginUserSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(128),
}) satisfies z.ZodType<LoginUserInput>;

export const verifyTwoFactorSchema = z.object({
  challengeId: z.string().uuid('challengeId inválido'),
  code: z.string().regex(/^\d{6}$/, 'O código deve ter 6 dígitos'),
}) satisfies z.ZodType<VerifyTwoFactorInput>;

export const listLoginAttemptsQuerySchema = z.object({
  email: z.email().optional(),
  status: z
    .enum([
      'INVALID_CREDENTIALS',
      'UNVERIFIED_USER',
      'CODE_SENT',
      'INVALID_CODE',
      'EXPIRED',
      'BLOCKED',
      'SUCCESS',
    ])
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(10),
}) satisfies z.ZodType<ListLoginAttemptsInput>;