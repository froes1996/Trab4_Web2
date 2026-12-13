export type LoginAttemptStatus =
  | 'INVALID_CREDENTIALS'
  | 'UNVERIFIED_USER'
  | 'CODE_SENT'
  | 'INVALID_CODE'
  | 'EXPIRED'
  | 'BLOCKED'
  | 'SUCCESS';

export interface LoginAttemptRecord {
  email: string;
  status: LoginAttemptStatus;
  occurredAt: Date;
}

export interface LoginAttemptRepository {
  record(attempt: LoginAttemptRecord): Promise<void>;
}