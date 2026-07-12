import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  GoogleOauthService,
  GOOGLE_OAUTH_SETTING_KEY,
} from './google-oauth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('GoogleOauthService', () => {
  let service: GoogleOauthService;
  let prisma: {
    systemSetting: {
      findUnique: jest.Mock;
      upsert: jest.Mock;
      deleteMany: jest.Mock;
    };
  };
  let env: Record<string, string | undefined>;
  let fetchMock: jest.Mock;

  const storedRow = (over: Partial<Record<string, unknown>> = {}) => ({
    key: GOOGLE_OAUTH_SETTING_KEY,
    value: JSON.stringify({
      refreshToken: 'refresh-1',
      email: 'owner@example.com',
      scope: 'https://www.googleapis.com/auth/drive',
      connectedAt: '2026-07-12T00:00:00.000Z',
      ...over,
    }),
  });

  beforeEach(() => {
    env = {
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
    };
    const config = { get: (key: string) => env[key] };
    prisma = {
      systemSetting: {
        findUnique: jest.fn(),
        upsert: jest.fn(),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    fetchMock = jest.fn();
    global.fetch = fetchMock;
    service = new GoogleOauthService(
      config as unknown as ConfigService,
      prisma as unknown as PrismaService,
    );
  });

  describe('buildAuthUrl', () => {
    it('includes the offline-consent params Google needs to issue a refresh token', () => {
      const url = new URL(service.buildAuthUrl('state-123'));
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
      expect(url.searchParams.get('scope')).toContain('auth/drive');
    });

    it('throws 503 when the client env vars are missing', () => {
      env.GOOGLE_CLIENT_SECRET = undefined;
      expect(() => service.buildAuthUrl('s')).toThrow(
        ServiceUnavailableException,
      );
    });
  });

  describe('handleCallback', () => {
    it('exchanges the code, stores the refresh token, and returns the email', async () => {
      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              access_token: 'access-1',
              refresh_token: 'refresh-1',
              expires_in: 3600,
              scope: 'https://www.googleapis.com/auth/drive',
            }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({ user: { emailAddress: 'owner@example.com' } }),
        });

      await expect(service.handleCallback('code-1')).resolves.toBe(
        'owner@example.com',
      );

      const upsert = prisma.systemSetting.upsert.mock.calls[0][0];
      expect(upsert.where).toEqual({ key: GOOGLE_OAUTH_SETTING_KEY });
      const saved = JSON.parse(upsert.create.value);
      expect(saved.refreshToken).toBe('refresh-1');
      expect(saved.email).toBe('owner@example.com');
    });

    it('rejects when Google returns no refresh token', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({ access_token: 'access-1', expires_in: 3600 }),
      });

      await expect(service.handleCallback('code-1')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.systemSetting.upsert).not.toHaveBeenCalled();
    });

    it('rejects when the token endpoint errors', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: () => Promise.resolve('invalid_grant'),
      });

      await expect(service.handleCallback('bad-code')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('getStatus', () => {
    it('reports disconnected when nothing is stored', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(null);

      await expect(service.getStatus()).resolves.toEqual({
        connected: false,
        email: null,
        scope: null,
        connectedAt: null,
      });
    });

    it('reports the connected account without exposing the token', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(storedRow());

      const status = await service.getStatus();
      expect(status.connected).toBe(true);
      expect(status.email).toBe('owner@example.com');
      expect(JSON.stringify(status)).not.toContain('refresh-1');
    });
  });

  describe('getAccessToken', () => {
    it('throws 503 when no account is connected', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(null);

      await expect(service.getAccessToken()).rejects.toThrow(
        ServiceUnavailableException,
      );
    });

    it('mints an access token from the stored refresh token and caches it', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(storedRow());
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({ access_token: 'minted-1', expires_in: 3600 }),
      });

      await expect(service.getAccessToken()).resolves.toBe('minted-1');
      // Second call must come from the cache, not another network hit.
      await expect(service.getAccessToken()).resolves.toBe('minted-1');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
      expect(body.get('grant_type')).toBe('refresh_token');
      expect(body.get('refresh_token')).toBe('refresh-1');
    });
  });

  describe('disconnect', () => {
    it('revokes the token and deletes the stored row', async () => {
      prisma.systemSetting.findUnique.mockResolvedValue(storedRow());
      fetchMock.mockResolvedValueOnce({ ok: true });

      await service.disconnect();

      expect(fetchMock).toHaveBeenCalledWith(
        'https://oauth2.googleapis.com/revoke',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(prisma.systemSetting.deleteMany).toHaveBeenCalledWith({
        where: { key: GOOGLE_OAUTH_SETTING_KEY },
      });
    });
  });
});
