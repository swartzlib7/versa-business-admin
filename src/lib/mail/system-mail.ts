/**
 * System mailbox. Active when Settings points at a Credential whose SMTP block is on.
 * Design: docs/production/state/state_account_mail.md
 */
import nodemailer from "nodemailer";
import { getSiteSettingsFixture } from "@/lib/fixtures/site-settings";
import { readRecordSecret } from "@/lib/secrets/read-secret";

type SmtpBlock = {
  enabled?: boolean;
  host?: string;
  port?: number;
  encryption?: string;
};

type Mailbox = {
  from: string;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
};

export type OutboundMail = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

function readConfig(raw: unknown): Record<string, unknown> | null {
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return raw && typeof raw === "object" ? (raw as Record<string, unknown>) : null;
}

export async function loadSystemMailbox(): Promise<Mailbox | null> {
  const credentialId = getSiteSettingsFixture().email_delivery?.credential_id?.trim() ?? "";
  if (!credentialId) return null;
  // 1.0.18: the configuration is encrypted and masked on API reads; read the real value.
  const config = readConfig(await readRecordSecret(credentialId, "configuration").catch(() => null));
  if (!config) return null;
  const smtp = (config.smtp ?? {}) as SmtpBlock;
  const host = String(smtp.host ?? "").trim();
  if (smtp.enabled !== true || !host) return null;
  const auth = (config.auth ?? {}) as { username?: string; password?: string };
  const address = String(config.email_address ?? auth.username ?? "").trim();
  if (!address || !auth.password) return null;
  const name = String(config.display_name ?? "").trim();
  const encryption = String(smtp.encryption ?? "starttls").toLowerCase();
  return {
    from: name ? `"${name.replace(/"/g, "")}" <${address}>` : address,
    host,
    port: Number(smtp.port) || (encryption === "ssl" ? 465 : 587),
    secure: encryption === "ssl",
    user: String(auth.username ?? address),
    password: String(auth.password),
  };
}

export async function mailIsActive(): Promise<boolean> {
  return (await loadSystemMailbox()) !== null;
}

/** Send one message from the system mailbox. Every attempt is written to the mail log (1.0.40). */
export async function sendSystemMail(message: OutboundMail): Promise<void> {
  const { logMail } = await import("@/lib/logs/mail-log");
  try {
    const mailbox = await loadSystemMailbox();
    if (!mailbox) throw new Error("MAIL_NOT_CONFIGURED");
    const transport = nodemailer.createTransport({
      host: mailbox.host,
      port: mailbox.port,
      secure: mailbox.secure,
      auth: { user: mailbox.user, pass: mailbox.password },
      requireTLS: !mailbox.secure && mailbox.port === 587,
    });
    await transport.sendMail({
      from: mailbox.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    await logMail({ to: message.to, subject: message.subject, error: reason === "MAIL_NOT_CONFIGURED" ? "No system mailbox is set (Settings, E-Mail Delivery)." : reason });
    throw err;
  }
  await logMail({ to: message.to, subject: message.subject });
}
