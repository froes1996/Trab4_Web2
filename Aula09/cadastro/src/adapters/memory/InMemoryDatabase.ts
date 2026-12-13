import type { LoginAttemptRecord } from '../../application/ports/LoginAttemptRepository.js';
import type { User } from '../../domain/User.js';

export class InMemoryDatabase {
  readonly users = new Map<string, User>();
  readonly loginAttempts: LoginAttemptRecord[] = [];
}