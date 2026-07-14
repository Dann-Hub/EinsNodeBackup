import { BadRequestException, NotFoundException } from '@nestjs/common';
import { GalleryService } from './gallery.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { StorageService } from '../storage/storage.service';
import type { GoogleOauthService } from '../google-oauth/google-oauth.service';
import type { DriveImportService } from './drive-import.service';
import type { PhotosPickerService } from './photos-picker.service';

describe('GalleryService (Google import flows)', () => {
  let service: GalleryService;
  let prisma: {
    galleryCollection: {
      create: jest.Mock;
      update: jest.Mock;
      findUnique: jest.Mock;
      findFirst: jest.Mock;
      findMany: jest.Mock;
      delete: jest.Mock;
    };
    galleryItem: { create: jest.Mock; findMany: jest.Mock };
  };
  let auditLogs: { createLog: jest.Mock };
  let storage: { uploadBuffer: jest.Mock; uploadFile: jest.Mock };
  let googleOauth: {
    exchangeCode: jest.Mock;
    refreshAccessToken: jest.Mock;
    fetchAccountEmail: jest.Mock;
    revokeToken: jest.Mock;
  };
  let driveImport: { fetchFileMeta: jest.Mock; downloadImage: jest.Mock };
  let photosPicker: {
    createSession: jest.Mock;
    getSession: jest.Mock;
    listMediaItems: jest.Mock;
    deleteSession: jest.Mock;
    downloadImage: jest.Mock;
  };

  const collectionRow = (over: Partial<Record<string, unknown>> = {}) => ({
    id: 'col-1',
    title: 'Homecoming',
    slug: 'homecoming',
    eventDate: null,
    coverImageUrl: null,
    published: true,
    sortOrder: 0,
    createdAt: new Date('2026-07-13T00:00:00.000Z'),
    updatedAt: new Date('2026-07-13T00:00:00.000Z'),
    ...over,
  });

  const exchangedTokens = () => ({
    accessToken: 'access-1',
    refreshToken: 'refresh-1',
    expiresAt: Date.now() + 3600 * 1000,
    scope: null,
  });

  beforeEach(() => {
    prisma = {
      galleryCollection: {
        create: jest.fn(),
        update: jest.fn(),
        findUnique: jest.fn().mockResolvedValue(null),
        findFirst: jest.fn(),
        findMany: jest.fn().mockResolvedValue([]),
        delete: jest.fn(),
      },
      galleryItem: {
        create: jest.fn().mockResolvedValue({ id: 'item-1' }),
        findMany: jest.fn().mockResolvedValue([]),
      },
    };
    auditLogs = { createLog: jest.fn().mockResolvedValue(undefined) };
    storage = {
      uploadBuffer: jest
        .fn()
        .mockResolvedValue('https://storage.googleapis.com/b/gallery/x.jpg'),
      uploadFile: jest.fn(),
    };
    googleOauth = {
      exchangeCode: jest.fn().mockResolvedValue(exchangedTokens()),
      refreshAccessToken: jest
        .fn()
        .mockResolvedValue({ token: 'access-2', expiresAt: Date.now() + 1e6 }),
      fetchAccountEmail: jest.fn().mockResolvedValue('admin@example.com'),
      revokeToken: jest.fn().mockResolvedValue(undefined),
    };
    driveImport = {
      fetchFileMeta: jest.fn().mockImplementation((_t, id: string) =>
        Promise.resolve({
          id,
          name: `${id}.HEIC`,
          mimeType: 'image/heic',
          thumbnailLink: `https://lh3/${id}=s220`,
        }),
      ),
      downloadImage: jest.fn().mockResolvedValue({
        buffer: Buffer.from('img'),
        contentType: 'image/jpeg',
      }),
    };
    photosPicker = {
      createSession: jest.fn().mockResolvedValue({
        id: 'session-1',
        pickerUri: 'https://photos.google.com/pick/abc',
        pollingConfig: { pollInterval: '5s' },
      }),
      getSession: jest.fn().mockResolvedValue({
        id: 'session-1',
        pickerUri: 'https://photos.google.com/pick/abc',
        mediaItemsSet: true,
      }),
      listMediaItems: jest.fn().mockResolvedValue([]),
      deleteSession: jest.fn().mockResolvedValue(undefined),
      downloadImage: jest.fn().mockResolvedValue({
        buffer: Buffer.from('img'),
        contentType: 'image/jpeg',
      }),
    };
    service = new GalleryService(
      prisma as unknown as PrismaService,
      auditLogs as unknown as AuditLogsService,
      storage as unknown as StorageService,
      googleOauth as unknown as GoogleOauthService,
      driveImport as unknown as DriveImportService,
      photosPicker as unknown as PhotosPickerService,
    );
  });

  describe('pending sources', () => {
    it('parks a Drive authorization and hands the frontend a short-lived access token', async () => {
      const pendingId = await service.createPendingSource('drive', 'code-1');
      expect(googleOauth.exchangeCode).toHaveBeenCalledWith('code-1');
      expect(photosPicker.createSession).not.toHaveBeenCalled();

      const pending = await service.getPendingSource(pendingId);
      expect(pending).toEqual({
        kind: 'drive',
        email: 'admin@example.com',
        accessToken: 'access-1',
      });
    });

    it('opens a Picker session for a Photos authorization and reports pick status', async () => {
      const pendingId = await service.createPendingSource('photos', 'code-1');
      expect(photosPicker.createSession).toHaveBeenCalledWith('access-1');

      const pending = await service.getPendingSource(pendingId);
      expect(pending).toMatchObject({
        kind: 'photos',
        pickerUri: 'https://photos.google.com/pick/abc',
        mediaItemsSet: true,
      });
    });

    it('404s on unknown pending ids', async () => {
      await expect(service.getPendingSource('nope')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('createDriveCollection', () => {
    const dto = {
      title: 'Homecoming',
      pendingId: '',
      fileIds: ['file-aaaaaaaaaa', 'file-bbbbbbbbbb'],
    };

    it('imports the picked files into GCS as ordinary items and consumes the pending auth', async () => {
      prisma.galleryCollection.create.mockResolvedValue(collectionRow());
      const pendingId = await service.createPendingSource('drive', 'code-1');

      const result = await service.createDriveCollection({
        ...dto,
        pendingId,
      });

      expect(result.imported).toBe(2);
      expect(result.skipped).toBe(0);
      expect(driveImport.downloadImage).toHaveBeenCalledTimes(2);
      expect(storage.uploadBuffer).toHaveBeenCalledTimes(2);
      // Converted renditions are stored with an extension matching the
      // actual bytes, not the HEIC source name.
      const [, contentType, storedName] = storage.uploadBuffer.mock
        .calls[0] as [Buffer, string, string, string];
      expect(contentType).toBe('image/jpeg');
      expect(storedName).toBe('file-aaaaaaaaaa.jpg');
      const itemArgs = prisma.galleryItem.create.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };
      expect(itemArgs.data).toMatchObject({
        collectionId: 'col-1',
        caption: 'file-aaaaaaaaaa',
        sortOrder: 0,
      });
      // Nothing Google-related persists and no revocation ever happens
      // (revoking kills the whole app↔account grant).
      expect(googleOauth.revokeToken).not.toHaveBeenCalled();
      await expect(service.getPendingSource(pendingId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('skips non-image picks and individual failures instead of aborting', async () => {
      driveImport.fetchFileMeta
        .mockResolvedValueOnce({
          id: 'f1',
          name: 'clip.mov',
          mimeType: 'video/quicktime',
        })
        .mockResolvedValueOnce({
          id: 'f2',
          name: 'ok.jpg',
          mimeType: 'image/jpeg',
        })
        .mockRejectedValueOnce(new Error('403'));
      prisma.galleryCollection.create.mockResolvedValue(collectionRow());
      const pendingId = await service.createPendingSource('drive', 'code-1');

      const result = await service.createDriveCollection({
        title: 'Homecoming',
        pendingId,
        fileIds: ['file-aaaaaaaaaa', 'file-bbbbbbbbbb', 'file-cccccccccc'],
      });
      expect(result.imported).toBe(1);
      expect(result.skipped).toBe(2);
    });

    it('rejects a Photos pending id', async () => {
      const pendingId = await service.createPendingSource('photos', 'code-1');
      await expect(
        service.createDriveCollection({ ...dto, pendingId }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('importDriveIntoCollection', () => {
    it('appends imports after the existing items', async () => {
      prisma.galleryCollection.findUnique.mockResolvedValue({
        ...collectionRow(),
        _count: { items: 3 },
      });
      const pendingId = await service.createPendingSource('drive', 'code-1');

      const result = await service.importDriveIntoCollection('col-1', {
        pendingId,
        fileIds: ['file-aaaaaaaaaa'],
      });

      expect(result.imported).toBe(1);
      const itemArgs = prisma.galleryItem.create.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };
      expect(itemArgs.data.sortOrder).toBe(3);
    });

    it('404s on an unknown collection', async () => {
      const pendingId = await service.createPendingSource('drive', 'code-1');
      await expect(
        service.importDriveIntoCollection('col-missing', {
          pendingId,
          fileIds: ['file-aaaaaaaaaa'],
        }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('createPhotosCollection', () => {
    it('refuses to import before the admin finished picking', async () => {
      photosPicker.getSession.mockResolvedValue({
        id: 'session-1',
        mediaItemsSet: false,
      });
      const pendingId = await service.createPendingSource('photos', 'code-1');
      await expect(
        service.createPhotosCollection({ title: 'Trip', pendingId }),
      ).rejects.toThrow(BadRequestException);
    });

    it('imports picked photos into GCS, skipping videos, then cleans up', async () => {
      photosPicker.listMediaItems.mockResolvedValue([
        {
          id: 'm1',
          type: 'PHOTO',
          mediaFile: { baseUrl: 'https://lh3/b1', filename: 'a.HEIC' },
        },
        { id: 'm2', type: 'VIDEO', mediaFile: { baseUrl: 'https://lh3/b2' } },
        {
          id: 'm3',
          type: 'PHOTO',
          mediaFile: { baseUrl: 'https://lh3/b3', filename: 'b.png' },
        },
      ]);
      prisma.galleryCollection.create.mockResolvedValue(collectionRow());
      const pendingId = await service.createPendingSource('photos', 'code-1');

      const result = await service.createPhotosCollection({
        title: 'Homecoming',
        pendingId,
      });

      expect(result.imported).toBe(2);
      expect(result.skipped).toBe(0);
      expect(photosPicker.downloadImage).toHaveBeenCalledTimes(2);
      expect(storage.uploadBuffer).toHaveBeenCalledTimes(2);
      const itemArgs = prisma.galleryItem.create.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };
      expect(itemArgs.data).toMatchObject({
        collectionId: 'col-1',
        caption: 'a',
        sortOrder: 0,
      });
      // Ephemeral by design: session deleted, pending gone, nothing revoked.
      expect(photosPicker.deleteSession).toHaveBeenCalled();
      expect(googleOauth.revokeToken).not.toHaveBeenCalled();
      await expect(service.getPendingSource(pendingId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('skips individual download failures instead of aborting the import', async () => {
      photosPicker.listMediaItems.mockResolvedValue([
        {
          id: 'm1',
          type: 'PHOTO',
          mediaFile: { baseUrl: 'https://lh3/b1', filename: 'a.jpg' },
        },
        {
          id: 'm2',
          type: 'PHOTO',
          mediaFile: { baseUrl: 'https://lh3/b2', filename: 'b.jpg' },
        },
      ]);
      photosPicker.downloadImage
        .mockRejectedValueOnce(new Error('baseUrl expired'))
        .mockResolvedValueOnce({
          buffer: Buffer.from('img'),
          contentType: 'image/jpeg',
        });
      prisma.galleryCollection.create.mockResolvedValue(collectionRow());
      const pendingId = await service.createPendingSource('photos', 'code-1');

      const result = await service.createPhotosCollection({
        title: 'Homecoming',
        pendingId,
      });
      expect(result.imported).toBe(1);
      expect(result.skipped).toBe(1);
    });
  });
});
