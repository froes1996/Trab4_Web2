import type { EmailSender } from '../../application/ports/EmailSender.js';

export class ConsoleEmailSender implements EmailSender {
  async sendVerificationCode(to: { name: string; email: string }, code: string): Promise<void> {
    console.log('──────────── E-MAIL (console) ────────────');
    console.log(`Para:    ${to.name} <${to.email}>`);
    console.log('Assunto: Seu código de verificação');
    console.log(`Código:  ${code}`);
    console.log('──────────────────────────────────────────');
  }

  async sendLoginCode(to: { name: string; email: string }, code: string): Promise<void> {
    console.log('──────────── E-MAIL 2FA (console) ────────');
    console.log(`Para:    ${to.name} <${to.email}>`);
    console.log('Assunto: Seu código de login (2FA)');
    console.log(`Código:  ${code}`);
    console.log('──────────────────────────────────────────');
  }
}