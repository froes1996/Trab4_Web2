export interface TwoFactorChallenge {
  challengeId: string;
  email: string;
  name: string;
  code: string;
  expiresAtMs: number;
}

export interface ChallengeStore {
  save(challenge: TwoFactorChallenge, ttlSeconds: number): Promise<void>;
  /**
   * Incrementa atomicamente o contador de tentativas do desafio.
   * Retorna a nova contagem (ou null se o desafio já expirou / não existe).
   */
  incrementAttempts(challengeId: string): Promise<number | null>;
  /** Remove o desafio e seu contador (usado ao estourar tentativas). */
  invalidate(challengeId: string): Promise<void>;
  /**
   * Consome o desafio atomicamente (GETDEL) apenas se existir e o código conferir,
   * ou retorna o desafio atomicamente para validação.
   * Aqui implementamos `getAndDelete` atômico (GETDEL no Redis):
   * apenas a primeira requisição concorrente recebe o desafio; todas as demais recebem null.
   */
  consume(challengeId: string): Promise<TwoFactorChallenge | null>;
}