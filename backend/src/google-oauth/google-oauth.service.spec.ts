import {
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleOauthService } from './google-oauth.service';
import { PrismaService } from '../prisma/prisma.service';

describe('GoogleOauthService', () => {
  let service: GoogleOauthService;
  let prisma: {
    googleAccount: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      upsert: jest.Mock;
      deleteMany: jest.Mock;
    };
  };
  let env: Record<string, string | undefined>;
  let fetchMock: jest.Mock;

  const accountRow = (over: Partial<Record<string, unknown>> = {}) => ({
    id: 'ga-1',
    email: 'owner@example.com',
    refreshToken: 'refresh-1',
    scope: 'https://www.googleapis.com/auth/drive',
    connectedAt: new Date('2026-07-12T00:00:00.000Z'),
    connectedById: 'user-1',
    ...over,
  });

  beforeEach(() => {
    env = {
      GOOGLE_CLIENT_ID: 'client-id',
      GOOGLE_CLIENT_SECRET: 'client-secret',
      GOOGLE_REDIRECT_URI: 'http://localhost:3000/api/auth/google/callback',
    };
    const config = { get: (key: string) => env[key] };
    prisma = {
      googleAccount: {
        findMany: jest.fn().mockResolvedValue([]),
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
    it('exchanges the code, upserts the account with its owner, and returns the email', async () => {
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

      await expect(service.handleCallback('code-1', 'user-1')).resolves.toBe(
        'owner@example.com',
      );

      const upsert = prisma.googleAccount.upsert.mock.calls[0][0];
      expect(upsert.where).toEqual({ email: 'owner@example.com' });
      expect(upsert.create.refreshToken).toBe('refresh-1');
      expect(upsert.create.connectedById).toBe('user-1');
      // Reconnecting must replace the token AND transfer ownership.
      expect(upsert.update.refreshToken).toBe('refresh-1');
      expect(upsert.update.connectedById).toBe('user-1');
    });

    it('rejects when Google returns no refresh token', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({ access_token: 'access-1', expires_in: 3600 }),
      });

      await expect(service.handleCallback('code-1', null)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.googleAccount.upsert).not.toHaveBeenCalled();
    });

    it('rejects when the account email cannot be resolved', async () => {
      fetchMock
        .mockResolvedValueOnce({
          ok: true,
          json: () =>
            Promise.resolve({
              access_token: 'access-1',
              refresh_token: 'refresh-1',
              expires_in: 3600,
            }),
        })
        .mockResolvedValueOnce({ ok: false, status: 500 });

      await expect(service.handleCallback('code-1', null)).rejects.toThrow(
        UnauthorizedException,
      );
      expect(prisma.googleAccount.upsert).not.toHaveBeenCalled();
    });

    it('rejects when the token endpoint errors', async () => {
      fetchMock.mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: () => Promise.resolve('invalid_grant'),
      });

      await expect(service.handleCallback('bad-code', null)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('getStatus', () => {
    it('reports disconnected when nothing is stored', async () => {
      prisma.googleAccount.findMany.mockResolvedValue([]);

      await expect(service.getStatus()).resolves.toEqual({
        connected: false,
        email: null,
        scope: null,
        connectedAt: null,
        accounts: [],
      });
    });

    it('lists connected accounts without exposing tokens', async () => {
      prisma.googleAccount.findMany.mockResolvedValue([
        accountRow(),
        accountRow({
          id: 'ga-2',
          email: 'second@example.com',
          connectedById: null,
        }),
      ]);

      const status = await service.getStatus();
      expect(status.connected).toBe(true);
      expect(status.email).toBe('owner@example.com');
      expect(status.accounts).toHaveLength(2);
      expect(status.accounts[1]).toMatchObject({
        email: 'second@example.com',
        shared: true,
      });
      expect(JSON.stringify(status)).not.toContain('refresh-1');
    });

    it('scopes the list to the requesting owner plus ownerless rows', async () => {
      prisma.googleAccount.findMany.mockResolvedValue([accountRow()]);

      await service.getStatus('user-1');

      const where = prisma.googleAccount.findMany.mock.calls[0][0].where;
      expect(where).toEqual({
        OR: [{ connectedById: 'user-1' }, { connectedById: null }],
      });
    });
  });

  describe('getAccessTokenFor', () => {
    it('throws 503 when that account is not connected', async () => {
      prisma.googleAccount.findUnique.mockResolvedValue(null);

      await expect(
        service.getAccessTokenFor('missing@example.com'),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('mints an access token from the stored refresh token and caches it per account', async () => {
      prisma.googleAccount.findUnique.mockResolvedValue(accountRow());
      fetchMock.mockResolvedValueOnce({
        ok: true,
        json: () =>
          Promise.resolve({ access_token: 'minted-1', expires_in: 3600 }),
      });

      await expect(
        service.getAccessTokenFor('owner@example.com'),
      ).resolves.toBe('minted-1');
      // Second call must come from the cache, not another network hit.
      await expect(
        service.getAccessTokenFor('owner@example.com'),
      ).resolves.toBe('minted-1');
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const body = fetchMock.mock.calls[0][1].body as URLSearchParams;
      expect(body.get('grant_type')).toBe('refresh_token');
      expect(body.get('refresh_token')).toBe('refresh-1');
    });
  });

  describe('disconnect', () => {
    it('revokes and deletes one account by email, scoped to its owner', async () => {
      prisma.googleAccount.findMany.mockResolvedValue([accountRow()]);
      fetchMock.mockResolvedValueOnce({ ok: true });

      await expect(
        service.disconnect('owner@example.com', 'user-1'),
      ).resolves.toEqual(['owner@example.com']);

      const where = prisma.googleAccount.findMany.mock.calls[0][0].where;
      expect(where).toEqual({
        email: 'owner@example.com',
        OR: [{ connectedById: 'user-1' }, { connectedById: null }],
      });
      expect(fetchMock).toHaveBeenCalledWith(
        'https://oauth2.googleapis.com/revoke',
        expect.objectContaining({ method: 'POST' }),
      );
      expect(prisma.googleAccount.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['ga-1'] } },
      });
    });

    it('404s when the email is not visible to the caller', async () => {
      prisma.googleAccount.findMany.mockResolvedValue([]);

      await expect(
        service.disconnect('other@example.com', 'user-1'),
      ).rejects.toThrow(NotFoundException);
      expect(prisma.googleAccount.deleteMany).not.toHaveBeenCalled();
    });
  });
});
