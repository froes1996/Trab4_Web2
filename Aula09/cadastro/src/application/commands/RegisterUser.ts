import { User } from '../../domain/User.js';
import { EmailAlreadyRegisteredError } from '../../domain/errors.js';
import type { CodeGenerator } from '../ports/CodeGenerator.js';
import type { EmailSender } from '../ports/EmailSender.js';
import type { PasswordHasher } from '../ports/PasswordHasher.js';
import type { UserRepository } from '../ports/UserRepository.js';

export interface RegisterUserInput {
  name: string;
  email: string;
  password?: string;
}

export class RegisterUser {
  constructor(
    private readonly users: UserRepository,
    private readonly emailSender: EmailSender,
    private readonly codeGenerator: CodeGenerator,
    private readonly passwordHasher?: PasswordHasher,
  ) {}

  async execute(input: RegisterUserInput): Promise<{ name: string; email: string; verified: boolean }> {
    const code = this.codeGenerator.generate();
    const passwordHash =
      input.password && this.passwordHasher ? await this.passwordHasher.hash(input.password) : '';

    const user = User.create(input.name, input.email, code, passwordHash);

    if (await this.users.findByEmail(user.email)) {
      throw new EmailAlreadyRegisteredError(user.email);
    }

    await this.emailSender.sendVerificationCode(user, code);
    await this.users.save(user);

    return { name: user.name, email: user.email, verified: user.verified };
  }
}