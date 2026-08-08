import { Injectable, Logger } from '@nestjs/common';
import { SettingsService } from '../settings/settings.service';
import type { BrandingValues, EmailContent } from './templates';
import { brandName } from './templates';

const BREVO_API_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Transactional email via Brevo's HTTP API (no SDK dependency). Configured
 * with BREVO_API_KEY and MAIL_FROM in `Name <address>` form — the domain (or
 * sender) must be verified in Brevo. When either is missing, sending is a
 * logged no-op that returns false so callers can tell the user the email did
 * not go out instead of failing the whole request.
 *
 * MAIL_FROM only has to carry the verified *address*: the display name
 * defaults to whatever this association configured as its brand name, so
 * rebranding doesn't require redeploying with a new env var. A name written
 * explicitly into MAIL_FROM still wins, for deployments that need the sender
 * to read differently from the site.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly settings: SettingsService) {}

  get isConfigured(): boolean {
    return !!(process.env.BREVO_API_KEY && process.env.MAIL_FROM);
  }

  /** Parses MAIL_FROM: `Name <address>` or a bare address. */
  private sender(fallbackName?: string): { name?: string; email: string } {
    const raw = (process.env.MAIL_FROM ?? '').trim();
    const match = raw.match(/^(.*)<\s*(.+?)\s*>$/);
    if (match) {
      const name = match[1].trim().replace(/^"|"$/g, '');
      const resolved = name || fallbackName?.trim();
      return resolved
        ? { name: resolved, email: match[2] }
        : { email: match[2] };
    }
    return fallbackName?.trim()
      ? { name: fallbackName.trim(), email: raw }
      : { email: raw };
  }

  /**
   * Sends an email whose content depends on this association's branding.
   *
   * Resolving the catalog here means one read serves both the body and the
   * sender name, and callers never have to reach for SettingsService just to
   * put the right name in a subject line.
   */
  async sendBranded(
    to: string,
    build: (brand: BrandingValues) => EmailContent,
  ): Promise<boolean> {
    let brand: BrandingValues = {};
    try {
      brand = await this.settings.getBranding();
    } catch (err) {
      // Branding is decoration on an email that still has to go out — a reset
      // link the user is waiting for must not be lost to a settings read.
      this.logger.error(
        'Could not resolve branding for email; sending unbranded',
        err instanceof Error ? err.stack : String(err),
      );
    }

    const { subject, html } = build(brand);
    return this.send(to, subject, html, brandName(brand));
  }

  async send(
    to: string,
    subject: string,
    html: string,
    senderName?: string,
  ): Promise<boolean> {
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
          sender: this.sender(senderName),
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
