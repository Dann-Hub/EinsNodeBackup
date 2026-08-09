import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const DRIVE_ABOUT_URL =
  'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';

// Per-source gallery scopes, requested only for the flow that needs them.
// Drive uses drive.readonly because it's the narrowest scope that can list
// a picked folder's children — drive.file cannot: a Picker folder grant
// covers only the folder object (files.list returns [], and
// permissions.create on it 403s with appNotAuthorizedToChild; both
// empirically confirmed 2026-07-14). drive.readonly is a *restricted*
// scope: while the OAuth consent screen is in Testing only test users can
// consent, and publishing requires Google's restricted-scope verification
// (CASA). The credential is still discarded right after the one-time
// import. Photos uses the hosted-Picker scope, which only reaches items
// the admin picks there.
export const GALLERY_SOURCE_SCOPES: Record<'drive' | 'photos', string> = {
  drive: 'https://www.googleapis.com/auth/drive.readonly',
  photos: 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly',
};

export interface ExchangedTokens {
  accessToken: string;
  refreshToken: string;
  /** Epoch ms the access token expires at (minus a safety minute). */
  expiresAt: number;
  scope: string | null;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

/**
 * Stateless helper for Google's OAuth 2.0 authorization-code flow. It
 * builds consent URLs, exchanges codes, and refreshes/revokes tokens —
 * nothing is persisted here. The gallery stores the resulting refresh
 * token on the collection it authorizes (Drive) or discards it after a
 * one-time import (Photos). Tokens never leave the backend.
 */
@Injectable()
export class GoogleOauthService {
  private readonly logger = new Logger(GoogleOauthService.name);

  constructor(private readonly config: ConfigService) {}

  private get clientId(): string | undefined {
    return this.config.get<string>('GOOGLE_CLIENT_ID');
  }

  private get clientSecret(): string | undefined {
    return this.config.get<string>('GOOGLE_CLIENT_SECRET');
  }

  private get redirectUri(): string | undefined {
    return this.config.get<string>('GOOGLE_REDIRECT_URI');
  }

  get isConfigured(): boolean {
    return Boolean(this.clientId && this.clientSecret && this.redirectUri);
  }

  /** Throws 503 when the GOOGLE_* env vars are missing. */
  assertConfigured(): void {
    if (!this.isConfigured) {
      throw new ServiceUnavailableException(
        'Google OAuth is not configured (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REDIRECT_URI)',
      );
    }
  }

  buildAuthUrl(state: string, scope: string): string {
    this.assertConfigured();
    const url = new URL(AUTH_URL);
    url.searchParams.set('client_id', this.clientId as string);
    url.searchParams.set('redirect_uri', this.redirectUri as string);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', scope);
    // offline + consent is what makes Google return a refresh token, and
    // return a fresh one on re-authorization instead of omitting it.
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
    url.searchParams.set('state', state);
    return url.toString();
  }

  /**
   * Exchanges the callback code for tokens. Rejects responses without a
   * refresh token — the Drive flow persists it and the Photos flow may
   * need it to outlive the first access token during a long import.
   */
  async exchangeCode(code: string): Promise<ExchangedTokens> {
    this.assertConfigured();
    const body = new URLSearchParams({
      code,
      client_id: this.clientId as string,
      client_secret: this.clientSecret as string,
      redirect_uri: this.redirectUri as string,
      grant_type: 'authorization_code',
    });
    const res = await fetch(TOKEN_URL, { method: 'POST', body });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      this.logger.error(`Code exchange failed (${res.status}): ${detail}`);
      throw new UnauthorizedException('Google code exchange failed');
    }
    const tokens = (await res.json()) as TokenResponse;
    if (!tokens.refresh_token) {
      // Only happens when prompt=consent was bypassed; nothing durable to use.
      throw new UnauthorizedException('Google returned no refresh token');
    }
    return {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token,
      expiresAt: Date.now() + (tokens.expires_in - 60) * 1000,
      scope: tokens.scope ?? null,
    };
  }

  /**
   * Mints a fresh access token from a refresh token. Throws 503 when the
   * refresh fails (invalid_grant = revoked/expired — re-authorizing the
   * collection is the only fix).
   */
  async refreshAccessToken(
    refreshToken: string,
  ): Promise<{ token: string; expiresAt: number }> {
    this.assertConfigured();
    const body = new URLSearchParams({
      client_id: this.clientId as string,
      client_secret: this.clientSecret as string,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    });
    const res = await fetch(TOKEN_URL, { method: 'POST', body });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      this.logger.error(`Token refresh failed (${res.status}): ${detail}`);
      throw new ServiceUnavailableException(
        'Google token refresh failed — re-authorize this collection',
      );
    }
    const tokens = (await res.json()) as TokenResponse;
    return {
      token: tokens.access_token,
      expiresAt: Date.now() + (tokens.expires_in - 60) * 1000,
    };
  }

  /** The authorized account's email, or null when it can't be resolved. */
  async fetchAccountEmail(accessToken: string): Promise<string | null> {
    try {
      const res = await fetch(DRIVE_ABOUT_URL, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!res.ok) return null;
      const about = (await res.json()) as {
        user?: { emailAddress?: string };
      };
      return about.user?.emailAddress ?? null;
    } catch {
      return null;
    }
  }

  /**
   * Best-effort revocation. Use with care: Google revokes the whole
   * app↔account grant, not just this token — the gallery deliberately
   * never calls this for its per-collection credentials.
   */
  async revokeToken(token: string): Promise<void> {
    await fetch(REVOKE_URL, {
      method: 'POST',
      body: new URLSearchParams({ token }),
    }).catch((err: unknown) =>
      this.logger.warn(`Token revocation failed: ${String(err)}`),
    );
  }
}
