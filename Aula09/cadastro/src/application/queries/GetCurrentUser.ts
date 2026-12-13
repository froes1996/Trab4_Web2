import { UnauthorizedSessionError } from '../../domain/errors.js';
import type { SessionStore } from '../ports/SessionStore.js';

export class GetCurrentUser {
  constructor(private readonly sessions: SessionStore) {}

  async execute(token: string | undefined): Promise<{ name: string; email: string }> {
    if (!token) {
      throw new UnauthorizedSessionError();
    }
    const session = await this.sessions.findByToken(token);
    if (!session) {
      throw new UnauthorizedSessionError();
    }
    return { name: session.name, email: session.email };
  }
}