import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GALLERY_SOURCE_SCOPES,
  GoogleOauthService,
} from './google-oauth.service';

describe('GoogleOauthService', () => {
  let service: GoogleOauthService;
  let env: Record<string, string | undefined>;
  let fetchMock: jest.Mock;

  const jsonResponse = (body: unknown, ok = true, status = 200) => ({
    ok,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  });

  beforeEach(() => {
    env = {
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:3001/api/gallery/source/callback',
    };
    const config = { get: (key: string) => env[key] };
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    service = new GoogleOauthService(config as unknown as ConfigService);
  });

  describe('buildAuthUrl', () => {
    it('includes the offline-consent params Google needs to issue a refresh token', () => {
      const url = new URL(
        service.buildAuthUrl('state-123', GALLERY_SOURCE_SCOPES.drive),
      );
      expect(url.origin + url.pathname).toBe(
        'https://accounts.google.com/o/oauth2/v2/auth',
      );
      expect(url.searchParams.get('client_id')).toBe('client-id');
      expect(url.searchParams.get('redirect_uri')).toBe(
        env.GOOGLE_REDIRECT_URI,
      );
      expect(url.searchParams.get('state')).toBe('state-123');
      expect(url.searchParams.get('access_type')).toBe('offline');
      expect(url.searchParams.get('prompt')).toBe('consent');
    });

    it('requests exactly the scope the caller passes, per source kind', () => {
      const drive = new URL(
        service.buildAuthUrl('s', GALLERY_SOURCE_SCOPES.drive),
      );
      // drive.readonly is required to list a picked folder's children —
      // drive.file folder grants don't expose them (tested).
      expect(drive.searchParams.get('scope')).toBe(
        'https://www.googleapis.com/auth/drive.readonly',
      );
      const photos = new URL(
        service.buildAuthUrl('s', GALLERY_SOURCE_SCOPES.photos),
      );
      expect(photos.searchParams.get('scope')).toBe(
        'https://www.googleapis.com/auth/photospicker.mediaitems.readonly',
      );
    });

    it('throws 503 when the client env vars are missing', () => {
      env.GOOGLE_CLIENT_SECRET = undefined;
      expect(() =>
        service.buildAuthUrl('s', GALLERY_SOURCE_SCOPES.drive),
      ).toThrow(ServiceUnavailableException);
    });
  });

  describe('exchangeCode', () => {
    it('returns the token set with a computed expiry', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({
          access_token: 'access-1',
          refresh_token: 'refresh-1',
          expires_in: 3600,
          scope: GALLERY_SOURCE_SCOPES.drive,
        }),
      );
      const before = Date.now();
      const tokens = await service.exchangeCode('code-1');
      expect(tokens.accessToken).toBe('access-1');
      expect(tokens.refreshToken).toBe('refresh-1');
      expect(tokens.scope).toBe(GALLERY_SOURCE_SCOPES.drive);
      // expires_in minus the safety minute
      expect(tokens.expiresAt).toBeGreaterThanOrEqual(
        before + 3539 * 1000,
      );

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://oauth2.googleapis.com/token');
      const body = init.body as URLSearchParams;
      expect(body.get('grant_type')).toBe('authorization_code');
      expect(body.get('code')).toBe('code-1');
    });

    it('rejects a response without a refresh token', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ access_token: 'access-1', expires_in: 3600 }),
      );
      await expect(service.exchangeCode('code-1')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects when the token endpoint errors', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ error: 'invalid_grant' }, false, 400),
      );
      await expect(service.exchangeCode('code-1')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('refreshAccessToken', () => {
    it('mints a fresh access token from a refresh token', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ access_token: 'access-2', expires_in: 3600 }),
      );
      const minted = await service.refreshAccessToken('refresh-1');
      expect(minted.token).toBe('access-2');

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = init.body as URLSearchParams;
      expect(body.get('grant_type')).toBe('refresh_token');
      expect(body.get('refresh_token')).toBe('refresh-1');
    });

    it('throws 503 when the refresh fails (revoked/expired grant)', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ error: 'invalid_grant' }, false, 400),
      );
      await expect(service.refreshAccessToken('refresh-1')).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });

  describe('fetchAccountEmail', () => {
    it('resolves the authorized account email', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ user: { emailAddress: 'admin@example.com' } }),
      );
      await expect(service.fetchAccountEmail('access-1')).resolves.toBe(
        'admin@example.com',
      );
    });

    it('returns null instead of throwing on failure', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({}, false, 403));
      await expect(service.fetchAccountEmail('access-1')).resolves.toBeNull();
      fetchMock.mockRejectedValueOnce(new Error('network'));
      await expect(service.fetchAccountEmail('access-1')).resolves.toBeNull();
    });
  });

  describe('revokeToken', () => {
    it('posts to the revocation endpoint and swallows failures', async () => {
      fetchMock.mockRejectedValueOnce(new Error('network'));
      await expect(service.revokeToken('refresh-1')).resolves.toBeUndefined();
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://oauth2.googleapis.com/revoke');
      expect((init.body as URLSearchParams).get('token')).toBe('refresh-1');
    });
  });
});
