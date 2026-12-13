export interface UserSession {
  token: string;
  name: string;
  email: string;
}

export interface SessionStore {
  create(session: UserSession, ttlSeconds: number): Promise<void>;
  findByToken(token: string): Promise<UserSession | null>;
}