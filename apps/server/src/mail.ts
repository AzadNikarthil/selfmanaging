import nodemailer from "nodemailer";

export type Mail = { to: string; subject: string; text: string };
export type Mailer = { send(m: Mail): Promise<void> };

/** Keeps mail in memory (tests read `outbox`). */
export function memoryMailer(): Mailer & { outbox: Mail[] } {
  const outbox: Mail[] = [];
  return { outbox, async send(m) { outbox.push(m); } };
}

/** SMTP: mailpit on this laptop (http://localhost:8025 shows the mail); a real provider in production. */
export function smtpMailer(transport: string | Parameters<typeof nodemailer.createTransport>[0], from: string): Mailer {
  const t = nodemailer.createTransport(transport);
  return { async send(m) { await t.sendMail({ from, ...m }); } };
}
