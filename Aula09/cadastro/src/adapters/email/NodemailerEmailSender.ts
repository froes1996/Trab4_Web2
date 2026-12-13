import nodemailer, { type Transporter } from 'nodemailer';
import type { EmailSender } from '../../application/ports/EmailSender.js';

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
}

export class NodemailerEmailSender implements EmailSender {
  private readonly transporter: Transporter;

  constructor(private readonly config: SmtpConfig) {
    this.transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
    });
  }

  async sendVerificationCode(to: { name: string; email: string }, code: string): Promise<void> {
    const info = await this.transporter.sendMail({
      from: this.config.from,
      to: `"${to.name}" <${to.email}>`,
      subject: 'Seu código de verificação',
      text: `Olá, ${to.name}! Seu código de verificação é: ${code}`,
      html: `<p>Olá, ${to.name}!</p><p>Seu código de verificação é: <strong>${code}</strong></p>`,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`E-mail enviado. Pré-visualização: ${previewUrl}`);
    }
  }

  async sendLoginCode(to: { name: string; email: string }, code: string): Promise<void> {
    const info = await this.transporter.sendMail({
      from: this.config.from,
      to: `"${to.name}" <${to.email}>`,
      subject: 'Seu código de acesso (2FA)',
      text: `Olá, ${to.name}! Seu código de login (válido por 60s) é: ${code}`,
      html: `<p>Olá, ${to.name}!</p><p>Seu código de login é: <strong>${code}</strong></p>`,
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`E-mail 2FA enviado. Pré-visualização: ${previewUrl}`);
    }
  }
}