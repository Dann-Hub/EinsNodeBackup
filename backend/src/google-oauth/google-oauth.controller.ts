import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { Request, Response } from 'express';
import { UserRole } from '@prisma/client';

import { GoogleOauthService } from './google-oauth.service';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

// Double-submit CSRF cookie for the OAuth round-trip: set when we redirect
// to Google, compared against the `state` query Google echoes back. Scoped
// to this controller's path so it never rides along on other requests.
const STATE_COOKIE = 'g_oauth_state';
const STATE_COOKIE_PATH = '/api/auth/google';

function stateCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    // lax is enough: Google returns via a top-level GET navigation, which
    // browsers include lax cookies on.
    sameSite: 'lax' as const,
    path: STATE_COOKIE_PATH,
    maxAge: 10 * 60 * 1000,
  };
}

@Controller('auth/google')
export class GoogleOauthController {
  private readonly logger = new Logger(GoogleOauthController.name);

  constructor(
    private readonly googleOauth: GoogleOauthService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  private frontendUrl(): string {
    return process.env.FRONTEND_URL || 'http://localhost:3000';
  }

  /** Starts the flow: admin visits this URL and lands on Google's consent page. */
  @Get()
  @Roles(UserRole.ADMIN)
  connect(@Res() res: Response) {
    this.googleOauth.assertConfigured();
    const state = randomBytes(16).toString('hex');
    res.cookie(STATE_COOKIE, state, stateCookieOptions());
    res.redirect(this.googleOauth.buildAuthUrl(state));
  }

  /**
   * Google redirects here with ?code & ?state (or ?error on denial).
   * Public because the browser arrives from accounts.google.com; the state
   * cookie proves the flow was started via the admin-only route above.
   * OptionalJwtAuthGuard recognizes the admin's session cookie when it
   * rides along so the audit log can name the actor.
   */
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get('callback')
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
    @CurrentUser() user?: AuthUser,
  ) {
    const cookies = req.cookies as Record<string, string | undefined>;
    const expectedState = cookies[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, { path: STATE_COOKIE_PATH });

    // Land the admin back on the gallery panel they started from.
    const returnTo = `${this.frontendUrl()}/dashboard/content?panel=gallery`;
    const fail = (reason: string) => {
      this.logger.warn(`Google OAuth callback rejected: ${reason}`);
      res.redirect(
        `${returnTo}&google=error&reason=${encodeURIComponent(reason)}`,
      );
    };

    if (error) return fail(error);
    if (!code) return fail('missing_code');
    if (!state || !expectedState || state !== expectedState) {
      return fail('state_mismatch');
    }

    try {
      const email = await this.googleOauth.handleCallback(
        code,
        user?.id ?? null,
      );
      if (user) {
        void this.auditLogs
          .createLog(
            'UPDATE',
            'SETTING',
            {
              id: user.id,
              email: user.email,
              userName: user.userName ?? undefined,
            },
            'google_oauth',
            `Connected Google account${email ? `: ${email}` : ''}`,
          )
          .catch((err: unknown) =>
            this.logger.error(
              'Audit log failed',
              err instanceof Error ? err.stack : String(err),
            ),
          );
      }
      res.redirect(`${returnTo}&google=connected`);
    } catch (err) {
      this.logger.error(
        'Google OAuth code exchange failed',
        err instanceof Error ? err.stack : String(err),
      );
      return fail('exchange_failed');
    }
  }

  /**
   * The caller's connected accounts (plus ownerless legacy rows) — only
   * the account owner sees their connection, and never the tokens.
   */
  @Get('status')
  @Roles(UserRole.ADMIN)
  status(@CurrentUser() user: AuthUser) {
    return this.googleOauth.getStatus(user.id);
  }

  /**
   * Disconnects one of the caller's accounts (?email=...) or, with no
   * email, all of them. Owner-scoped: other users' connections are
   * invisible here.
   */
  @Delete()
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async disconnect(
    @CurrentUser() user: AuthUser,
    @Query('email') email?: string,
  ) {
    const disconnected = await this.googleOauth.disconnect(
      email || undefined,
      user.id,
    );
    void this.auditLogs
      .createLog(
        'UPDATE',
        'SETTING',
        {
          id: user.id,
          email: user.email,
          userName: user.userName ?? undefined,
        },
        'google_oauth',
        `Disconnected Google account(s): ${disconnected.join(', ') || 'none'}`,
      )
      .catch((err: unknown) =>
        this.logger.error(
          'Audit log failed',
          err instanceof Error ? err.stack : String(err),
        ),
      );
    return { disconnected: true, emails: disconnected };
  }
}
