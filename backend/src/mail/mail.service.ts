import { Injectable, Logger } from '@nestjs/common';

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Transactional email via Brevo's HTTP API (no SDK dependency). Configured
 * with BREVO_API_KEY and MAIL_FROM in `Name <address>` form, e.g.
 * `GESA-UENR <no-reply@gesauenr.com>` — the domain (or sender) must be
 * verified in Brevo. When either is missing, sending is a logged no-op that
 * returns false so callers can tell the user the email did not go out
 * instead of failing the whole request.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  get isConfigured(): boolean {
    return !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM);
  }

  /** Parses MAIL_FROM: `Name <address>` or a bare address. */
  private sender(): { name?: string; email: string } {
    const raw = (process.env.MAIL_FROM ?? '').trim();
    const match = raw.match(/^(.*)<\s*(.+?)\s*>$/);
    if (match) {
      const name = match[1].trim().replace(/^"|"$/g, '');
      return name ? { name, email: match[2] } : { email: match[2] };
    }
    return { email: raw };
  }

  async send(to: string, subject: string, html: string): Promise<boolean> {
    if (!this.isConfigured) {
      this.logger.warn(
        `Mail not configured (BREVO_API_KEY / MAIL_FROM) — not sending "${subject}" to ${to}`,
      );
      return false;
    }

    try {
      const res = await fetch(BREVO_API_URL, {
        method: 'POST',
        headers: {
          'api-key': process.env.BREVO_API_KEY!,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: this.sender(),
          to: [{ email: to }],
          subject,
          htmlContent: html,
        }),
      });

      if (!res.ok) {
        this.logger.error(
          `Brevo rejected "${subject}" to ${to}: ${res.status} ${await res.text()}`,
        );
        return false;
      }

      this.logger.log(`Sent "${subject}" to ${to}`);
      return true;
    } catch (err) {
      this.logger.error(
        `Failed to send "${subject}" to ${to}`,
        err instanceof Error ? err.stack : String(err),
      );
      return false;
    }
  }
}
