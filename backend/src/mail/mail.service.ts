import { Injectable, Logger } from '@nestjs/common';

const RESEND_API_URL = 'https://api.resend.com/emails';

/**
 * Transactional email via Resend's HTTP API (no SDK dependency). Configured
 * with RESEND_API_KEY and MAIL_FROM (e.g. `GESA-UENR <no-reply@example.com>`
 * — the domain must be verified in Resend). When either is missing, sending
 * is a logged no-op that returns false so callers can tell the user the
 * email did not go out instead of failing the whole request.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  get isConfigured(): boolean {
    return !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
  }

  async send(to: string, subject: string, html: string): Promise<boolean> {
    if (!this.isConfigured) {
      this.logger.warn(
        `Mail not configured (RESEND_API_KEY / MAIL_FROM) — not sending "${subject}" to ${to}`,
      );
      return false;
    }

    try {
      const res = await fetch(RESEND_API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.MAIL_FROM,
          to,
          subject,
          html,
        }),
      });

      if (!res.ok) {
        this.logger.error(
          `Resend rejected "${subject}" to ${to}: ${res.status} ${await res.text()}`,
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
