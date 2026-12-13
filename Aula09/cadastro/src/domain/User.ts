import {
  InvalidUserDataError,
  InvalidVerificationCodeError,
  UserAlreadyVerifiedError,
} from './errors.js';

export class User {
  private constructor(
    readonly name: string,
    readonly email: string,
    readonly passwordHash: string,
    private verificationCode: string | null,
    private _verified: boolean,
  ) {}

  static create(name: string, email: string, verificationCode: string, passwordHash = ''): User {
    if (name.trim().length < 2) {
      throw new InvalidUserDataError('O nome deve ter pelo menos 2 caracteres');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new InvalidUserDataError('E-mail inválido');
    }
    return new User(name.trim(), email.toLowerCase(), passwordHash, verificationCode, false);
  }

  get verified(): boolean {
    return this._verified;
  }

  verify(code: string): void {
    if (this._verified) {
      throw new UserAlreadyVerifiedError();
    }
    if (code !== this.verificationCode) {
      throw new InvalidVerificationCodeError();
    }
    this._verified = true;
    this.verificationCode = null;
  }
}