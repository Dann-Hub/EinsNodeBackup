import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const DRIVE_ABOUT_URL =
  'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';

// Read-only: the gallery only lists folders and streams photo bytes, and
// requesting the narrowest scope that works keeps Google's app verification
// as light as possible (drive.readonly is still a restricted scope, but the
// consent screen honestly says "view" — no edit/create/delete). Override via
// GOOGLE_OAUTH_SCOPES if write access is ever needed (e.g. Drive uploads).
const DEFAULT_SCOPE = 'https://www.googleapis.com/auth/drive.readonly';

// SystemSetting row holding the connection. The `secret.` prefix is what
// SettingsService filters out of the admin settings API — renaming it
// would leak the refresh token to every admin's browser.
export const GOOGLE_OAUTH_SETTING_KEY = 'secret.google_oauth';

interface StoredConnection {
  refreshToken: string;
  email: string | null;
  scope: string;
  connectedAt: string;
}

export interface GoogleConnectionStatus {
  connected: boolean;
  email: string | null;
  scope: string | null;
  connectedAt: string | null;
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

/**
 * Server-side Google OAuth (authorization-code flow) for connecting one
 * Google account to the app — so gallery folders on that account work
 * without any sharing step (DriveService prefers this token). Stores the
 * refresh token in SystemSetting under a `secret.`-prefixed key that the
 * settings API never returns.
 */
@Injectable()
export class GoogleOauthService {
  private readonly logger = new Logger(GoogleOauthService.name);

  private accessTokenCache: { token: string; expiresAt: number } | null = null;

  // Bumped on every connect/disconnect so consumers holding caches keyed
  // to the connected identity (DriveService) know to drop them.
  private epoch = 0;

  get connectionEpoch(): number {
    return this.epoch;
  }

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  private get clientId(): string | undefined {
    return this.config.get<string>('GOOGLE_CLIENT_ID');
  }

  private get clientSecret(): string | undefined {
    return this.config.get<string>('GOOGLE_CLIENT_SECRET');
  }

  private get redirectUri(): string | undefined {
    return this.config.get<string>('GOOGLE_REDIRECT_URI');
  }

  private get scope(): string {
    return this.config.get<string>('GOOGLE_OAUTH_SCOPES') ?? DEFAULT_SCOPE;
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

  buildAuthUrl(state: string): string {
    this.assertConfigured();
    const url = new URL(AUTH_URL);
    url.searchParams.set('client_id', this.clientId as string);
    url.searchParams.set('redirect_uri', this.redirectUri as string);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', this.scope);
    // offline + consent is what makes Google return a refresh token, and
    // return a fresh one on reconnect instead of omitting it.
    url.searchParams.set('access_type', 'offline');
    url.searchParams.set('prompt', 'consent');
    url.searchParams.set('state', state);
    return url.toString();
  }

  /**
   * Exchanges the callback code, resolves the connected account's email,
   * and persists the refresh token. Returns the email for feedback.
   */
  async handleCallback(code: string): Promise<string | null> {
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
      // Only happens when prompt=consent was bypassed; nothing to store.
      throw new UnauthorizedException('Google returned no refresh token');
    }

    const email = await this.fetchConnectedEmail(tokens.access_token);
    const stored: StoredConnection = {
      refreshToken: tokens.refresh_token,
      email,
      scope: tokens.scope ?? this.scope,
      connectedAt: new Date().toISOString(),
    };
    await this.prisma.systemSetting.upsert({
      where: { key: GOOGLE_OAUTH_SETTING_KEY },
      update: { value: JSON.stringify(stored) },
      create: { key: GOOGLE_OAUTH_SETTING_KEY, value: JSON.stringify(stored) },
    });
    this.accessTokenCache = {
      token: tokens.access_token,
      expiresAt: Date.now() + (tokens.expires_in - 60) * 1000,
    };
    this.epoch++;
    this.logger.log(`Google account connected: ${email ?? 'unknown email'}`);
    return email;
  }

  private async fetchConnectedEmail(
    accessToken: string,
  ): Promise<string | null> {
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

  private async readStored(): Promise<StoredConnection | null> {
    const row = await this.prisma.systemSetting.findUnique({
      where: { key: GOOGLE_OAUTH_SETTING_KEY },
    });
    if (!row) return null;
    try {
      return JSON.parse(row.value) as StoredConnection;
    } catch {
      this.logger.error('Stored Google OAuth setting is not valid JSON');
      return null;
    }
  }

  async getStatus(): Promise<GoogleConnectionStatus> {
    const stored = await this.readStored();
    return {
      connected: Boolean(stored),
      email: stored?.email ?? null,
      scope: stored?.scope ?? null,
      connectedAt: stored?.connectedAt ?? null,
    };
  }

  /**
   * Mints (and caches) an access token from the stored refresh token —
   * this is what Drive upload code should call. Throws 503 when no
   * account is connected.
   */
  async getAccessToken(): Promise<string> {
    if (this.accessTokenCache && this.accessTokenCache.expiresAt > Date.now()) {
      return this.accessTokenCache.token;
    }
    const stored = await this.readStored();
    if (!stored) {
      throw new ServiceUnavailableException(
        'No Google account connected (visit /api/auth/google as an admin)',
      );
    }
    this.assertConfigured();
    const body = new URLSearchParams({
      client_id: this.clientId as string,
      client_secret: this.clientSecret as string,
      refresh_token: stored.refreshToken,
      grant_type: 'refresh_token',
    });
    const res = await fetch(TOKEN_URL, { method: 'POST', body });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      // invalid_grant = token revoked/expired (7-day cap while the OAuth
      // consent screen is in Testing) — reconnecting is the only fix.
      this.logger.error(`Refresh failed (${res.status}): ${detail}`);
      throw new ServiceUnavailableException(
        'Google token refresh failed — reconnect the Google account',
      );
    }
    const tokens = (await res.json()) as TokenResponse;
    this.accessTokenCache = {
      token: tokens.access_token,
      expiresAt: Date.now() + (tokens.expires_in - 60) * 1000,
    };
    return tokens.access_token;
  }

  /** Revokes the refresh token at Google (best effort) and forgets it. */
  async disconnect(): Promise<void> {
    const stored = await this.readStored();
    if (stored) {
      await fetch(REVOKE_URL, {
        method: 'POST',
        body: new URLSearchParams({ token: stored.refreshToken }),
      }).catch((err: unknown) =>
        this.logger.warn(`Token revocation failed: ${String(err)}`),
      );
    }
    await this.prisma.systemSetting.deleteMany({
      where: { key: GOOGLE_OAUTH_SETTING_KEY },
    });
    this.accessTokenCache = null;
    this.epoch++;
    this.logger.log('Google account disconnected');
  }
}
