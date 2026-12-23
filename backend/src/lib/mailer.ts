import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../config/env';
import { logger } from './logger';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

let transport: Transporter | undefined;

export async function sendMail(mail: Mail): Promise<void> {
  if (!env.SMTP_HOST) {
    // Only reachable outside production (env.ts enforces SMTP in production).
    logger.info({ to: mail.to, subject: mail.subject, text: mail.text }, 'SMTP not configured; mail logged instead');
    return;
  }
  transport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
  await transport.sendMail({ from: env.SMTP_FROM, ...mail });
}
