import {
  Injectable,
  Logger,
  NotFoundException,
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

export interface GoogleAccountStatus {
  email: string;
  scope: string;
  connectedAt: string;
  /** True for ownerless rows (legacy / owner deleted) every admin can see. */
  shared: boolean;
}

export interface GoogleConnectionStatus {
  connected: boolean;
  /** Oldest connection, kept for callers that predate multi-account. */
  email: string | null;
  scope: string | null;
  connectedAt: string | null;
  accounts: GoogleAccountStatus[];
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
  scope?: string;
}

/**
 * Server-side Google OAuth (authorization-code flow) for connecting Google
 * accounts to the app — so gallery folders on any connected account work
 * without a sharing step (DriveService tries each account's token). One row
 * per account in GoogleAccount, keyed by email; reconnecting the same
 * account replaces its refresh token. Tokens never leave the backend.
 */
@Injectable()
export class GoogleOauthService {
  private readonly logger = new Logger(GoogleOauthService.name);

  // Minted access tokens, one per connected account.
  private readonly accessTokenCache = new Map<
    string,
    { token: string; expiresAt: number }
  >();

  // Bumped on every connect/disconnect so consumers holding caches keyed
  // to the connected identities (DriveService) know to drop them.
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
   * and upserts the account (reconnecting replaces the stored refresh
   * token and transfers ownership to whoever reconnected). Returns the
   * email for feedback.
   */
  async handleCallback(
    code: string,
    connectedById: string | null,
  ): Promise<string> {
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
    if (!email) {
      // Accounts are keyed by email — without it we can't store the row
      // (or ever disconnect it individually).
      throw new UnauthorizedException(
        'Could not resolve the Google account email',
      );
    }

    const scope = tokens.scope ?? this.scope;
    await this.prisma.googleAccount.upsert({
      where: { email },
      update: { refreshToken: tokens.refresh_token, scope, connectedById },
      create: { email, refreshToken: tokens.refresh_token, scope, connectedById },
    });
    this.accessTokenCache.set(email, {
      token: tokens.access_token,
      expiresAt: Date.now() + (tokens.expires_in - 60) * 1000,
    });
    this.epoch++;
    this.logger.log(`Google account connected: ${email}`);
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

  /**
   * Connected accounts, oldest connection first. With `forUserId`, only
   * the accounts that user connected plus ownerless (legacy) rows —
   * account owners see their own connections, nobody else's. Unscoped
   * (DriveService) it returns every account, since the gallery resolves
   * folders against all connected identities.
   */
  async listAccounts(forUserId?: string): Promise<GoogleAccountStatus[]> {
    const rows = await this.prisma.googleAccount.findMany({
      where: forUserId
        ? { OR: [{ connectedById: forUserId }, { connectedById: null }] }
        : undefined,
      orderBy: { connectedAt: 'asc' },
      select: {
        email: true,
        scope: true,
        connectedAt: true,
        connectedById: true,
      },
    });
    return rows.map((row) => ({
      email: row.email,
      scope: row.scope,
      connectedAt: row.connectedAt.toISOString(),
      shared: row.connectedById === null,
    }));
  }

  async getStatus(forUserId?: string): Promise<GoogleConnectionStatus> {
    const accounts = await this.listAccounts(forUserId);
    const first = accounts[0] ?? null;
    return {
      connected: accounts.length > 0,
      email: first?.email ?? null,
      scope: first?.scope ?? null,
      connectedAt: first?.connectedAt ?? null,
      accounts,
    };
  }

  /**
   * Mints (and caches) an access token for one connected account. Throws
   * 503 when that account is not connected or its refresh fails —
   * DriveService catches this and moves on to the next account.
   */
  async getAccessTokenFor(email: string): Promise<string> {
    const cached = this.accessTokenCache.get(email);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.token;
    }
    const row = await this.prisma.googleAccount.findUnique({
      where: { email },
    });
    if (!row) {
      throw new ServiceUnavailableException(
        `No Google account connected for ${email}`,
      );
    }
    this.assertConfigured();
    const body = new URLSearchParams({
      client_id: this.clientId as string,
      client_secret: this.clientSecret as string,
      refresh_token: row.refreshToken,
      grant_type: 'refresh_token',
    });
    const res = await fetch(TOKEN_URL, { method: 'POST', body });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      // invalid_grant = token revoked/expired (7-day cap while the OAuth
      // consent screen is in Testing) — reconnecting is the only fix.
      this.logger.error(
        `Refresh failed for ${email} (${res.status}): ${detail}`,
      );
      throw new ServiceUnavailableException(
        `Google token refresh failed for ${email} — reconnect the account`,
      );
    }
    const tokens = (await res.json()) as TokenResponse;
    this.accessTokenCache.set(email, {
      token: tokens.access_token,
      expiresAt: Date.now() + (tokens.expires_in - 60) * 1000,
    });
    return tokens.access_token;
  }

  /**
   * Access token for the oldest connection — kept for single-account
   * callers. Throws 503 when nothing is connected.
   */
  async getAccessToken(): Promise<string> {
    const accounts = await this.listAccounts();
    if (accounts.length === 0) {
      throw new ServiceUnavailableException(
        'No Google account connected (visit /api/auth/google as an admin)',
      );
    }
    return this.getAccessTokenFor(accounts[0].email);
  }

  /**
   * Disconnects one account (by email) or, with no email, every account
   * the caller can see. Scoped to `forUserId`: owners can only touch
   * their own connections (plus ownerless legacy rows). Revokes refresh
   * tokens at Google best-effort. Returns the emails disconnected.
   */
  async disconnect(email?: string, forUserId?: string): Promise<string[]> {
    const ownerScope = forUserId
      ? { OR: [{ connectedById: forUserId }, { connectedById: null }] }
      : {};
    const where = { ...(email ? { email } : {}), ...ownerScope };
    const rows = await this.prisma.googleAccount.findMany({ where });
    if (email && rows.length === 0) {
      throw new NotFoundException(`No connected Google account: ${email}`);
    }
    for (const row of rows) {
      await fetch(REVOKE_URL, {
        method: 'POST',
        body: new URLSearchParams({ token: row.refreshToken }),
      }).catch((err: unknown) =>
        this.logger.warn(
          `Token revocation failed for ${row.email}: ${String(err)}`,
        ),
      );
      this.accessTokenCache.delete(row.email);
    }
    await this.prisma.googleAccount.deleteMany({
      where: { id: { in: rows.map((row) => row.id) } },
    });
    this.epoch++;
    const emails = rows.map((row) => row.email);
    this.logger.log(
      `Google account(s) disconnected: ${emails.join(', ') || 'none'}`,
    );
    return emails;
  }
}
