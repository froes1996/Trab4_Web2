import type {
  ListLoginAttemptsFilter,
  LoginAttemptDTO,
  LoginAttemptQueries,
} from '../ports/LoginAttemptQueries.js';
import type { Page } from '../ports/UserQueries.js';

export type ListLoginAttemptsInput = ListLoginAttemptsFilter;

export class ListLoginAttempts {
  constructor(private readonly queries: LoginAttemptQueries) {}

  async execute(input: ListLoginAttemptsInput): Promise<Page<LoginAttemptDTO>> {
    return this.queries.list(input);
  }
}