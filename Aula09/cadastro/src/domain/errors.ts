export class InvalidUserDataError extends Error {}

export class EmailAlreadyRegisteredError extends Error {
  constructor(email: string) {
    super(`O e-mail "${email}" já está cadastrado`);
  }
}

export class UserNotFoundError extends Error {
  constructor(email: string) {
    super(`Usuário "${email}" não encontrado`);
  }
}

export class InvalidVerificationCodeError extends Error {
  constructor() {
    super('Código de verificação inválido');
  }
}

export class UserAlreadyVerifiedError extends Error {
  constructor() {
    super('Usuário já verificado');
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super('E-mail ou senha inválidos');
  }
}

export class InvalidOrExpiredChallengeError extends Error {
  constructor() {
    super('Desafio inválido, expirado ou já utilizado');
  }
}

export class TooManyCodeAttemptsError extends Error {
  constructor() {
    super('Número máximo de tentativas excedido. Solicite um novo código.');
  }
}

export class UnauthorizedSessionError extends Error {
  constructor() {
    super('Sessão inválida ou expirada');
  }
}