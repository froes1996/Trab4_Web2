import type { LoginAttemptStatus } from './LoginAttemptRepository.js';
import type { Page } from './UserQueries.js';

export interface LoginAttemptDTO {
  email: string;
  status: LoginAttemptStatus;
  occurredAt: string;
}

export interface ListLoginAttemptsFilter {
  email?: string;
  status?: LoginAttemptStatus;
  page: number;
  pageSize: number;
}

export interface LoginAttemptQueries {
  list(filter: ListLoginAttemptsFilter): Promise<Page<LoginAttemptDTO>>;
}