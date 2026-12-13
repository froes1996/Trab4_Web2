import type {
  ListLoginAttemptsFilter,
  LoginAttemptDTO,
  LoginAttemptQueries,
} from '../../application/ports/LoginAttemptQueries.js';
import type {
  LoginAttemptRecord,
  LoginAttemptRepository,
} from '../../application/ports/LoginAttemptRepository.js';
import type { Page } from '../../application/ports/UserQueries.js';
import type { InMemoryDatabase } from './InMemoryDatabase.js';

export class InMemoryLoginAttemptRepository implements LoginAttemptRepository {
  constructor(private readonly db: InMemoryDatabase) {}

  async record(attempt: LoginAttemptRecord): Promise<void> {
    this.db.loginAttempts.push(attempt);
  }
}

export class InMemoryLoginAttemptQueries implements LoginAttemptQueries {
  constructor(private readonly db: InMemoryDatabase) {}

  async list(filter: ListLoginAttemptsFilter): Promise<Page<LoginAttemptDTO>> {
    const emailFilter = filter.email?.trim().toLowerCase();
    const matching = [...this.db.loginAttempts]
      .filter((a) => (!emailFilter || a.email === emailFilter) && (!filter.status || a.status === filter.status))
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());

    const start = (filter.page - 1) * filter.pageSize;
    const items = matching.slice(start, start + filter.pageSize).map((a) => ({
      email: a.email,
      status: a.status,
      occurredAt: a.occurredAt.toISOString(),
    }));

    return { items, total: matching.length, page: filter.page, pageSize: filter.pageSize };
  }
}