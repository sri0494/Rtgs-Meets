import { env } from '../config/env';
import { logger } from './logger';

export type MailErrorKind = 'AUTH' | 'SENDER' | 'RECIPIENT' | 'RATE_LIMIT' | 'NETWORK' | 'CONFIG' | 'UNKNOWN';
export class MailError extends Error {
  constructor(public readonly kind: MailErrorKind, message: string) {
    super(message);
    this.name = 'MailError';
  }
}

export interface Mail {
  to: string;
  toName?: string;
  subject: string;
  text: string;
  html: string;
}
export interface SendResult {
  delivered: boolean;
  mode: 'relay' | 'dev-log';
}

const FRIENDLY: Record<MailErrorKind, string> = {
  AUTH: 'The email relay rejected the request. Check that MAIL_RELAY_SECRET matches RELAY_SECRET in the Apps Script.',
  SENDER: 'The email relay could not send the message. Check the Apps Script execution log.',
  RECIPIENT: 'The recipient email address was rejected as invalid.',
  RATE_LIMIT: "Google's daily email limit has been reached. Try again after 24 hours.",
  NETWORK: 'The email relay could not be reached. Please try again.',
  CONFIG: 'Email is not set up correctly. Check MAIL_RELAY_URL, MAIL_RELAY_SECRET and that the Apps Script access is "Anyone".',
  UNKNOWN: 'The email could not be sent.',
};
export const describeMailError = (e: unknown): string => (e instanceof MailError ? FRIENDLY[e.kind] : FRIENDLY.UNKNOWN);

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/** Builds matching plain-text and HTML bodies. */
export function renderMail(o: { heading: string; lines: string[]; action?: { label: string; url: string } }): { text: string; html: string } {
  const text = [o.heading, '', ...o.lines, ...(o.action ? ['', `${o.action.label}: ${o.action.url}`] : []), '', 'Real Time Governance Society, Government of Andhra Pradesh'].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#1e293b"><h2 style="color:#084636">${esc(o.heading)}</h2>${o.lines.map((l) => `<p>${esc(l)}</p>`).join('')}${
    o.action ? `<p><a href="${esc(o.action.url)}" style="background:#0b5f4a;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${esc(o.action.label)}</a></p><p style="font-size:12px;color:#64748b">If the button does not work, copy this link:<br>${esc(o.action.url)}</p>` : ''
  }<hr style="border:none;border-top:1px solid #e2e8f0"><p style="font-size:12px;color:#64748b">Real Time Governance Society, Government of Andhra Pradesh</p></div>`;
  return { text, html };
}

const RELAY_ERRORS: Record<string, MailErrorKind> = { unauthorized: 'AUTH', invalid_recipient: 'RECIPIENT', quota: 'RATE_LIMIT', send_failed: 'SENDER' };

/**
 * Sends through the Google Apps Script relay (scripts/google-mail-relay.gs). Reports success only when the script confirms it.
 * Not retried: a request that timed out may still have been sent.
 * Without MAIL_RELAY_URL outside production it only logs the message and returns delivered:false.
 */
export async function sendMail(mail: Mail): Promise<SendResult> {
  if (!env.MAIL_RELAY_URL || !env.MAIL_RELAY_SECRET) {
    if (env.isProduction) throw new MailError('CONFIG', 'mail relay is not configured');
    logger.warn({ to: mail.to, subject: mail.subject, body: mail.text }, 'DEV MODE: mail relay not set, email NOT sent (logged only)');
    return { delivered: false, mode: 'dev-log' };
  }

  let res: Response;
  let raw: string;
  try {
    // Apps Script answers a POST with a redirect to the result; fetch follows it.
    res = await fetch(env.MAIL_RELAY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret: env.MAIL_RELAY_SECRET, fromName: env.MAIL_FROM_NAME, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html }),
      signal: AbortSignal.timeout(30_000),
    });
    raw = await res.text();
  } catch {
    logger.error('Mail relay request failed: network error or timeout');
    throw new MailError('NETWORK', 'network');
  }

  let body: { ok?: boolean; error?: string } | null = null;
  try {
    body = JSON.parse(raw) as { ok?: boolean; error?: string };
  } catch {
    // An HTML page (sign-in or error) means the URL or the deployment access setting is wrong.
  }
  if (res.ok && body?.ok === true) return { delivered: true, mode: 'relay' };

  logger.error({ status: res.status, relayError: body?.error }, 'Mail relay did not send the email');
  if (!body) throw new MailError('CONFIG', `relay returned http ${res.status} without JSON`);
  throw new MailError(RELAY_ERRORS[body.error ?? ''] ?? 'UNKNOWN', body.error ?? 'unknown');
}

/** For flows where the caller wants to report the result instead of throwing. */
export async function mailOutcome(fn: () => Promise<SendResult>): Promise<{ sent: boolean; mode?: SendResult['mode']; error?: string }> {
  try {
    const r = await fn();
    return r.delivered ? { sent: true, mode: r.mode } : { sent: false, mode: r.mode, error: 'Email is not configured (development mode): the message was logged on the server, not sent.' };
  } catch (e) {
    return { sent: false, error: describeMailError(e) };
  }
}
