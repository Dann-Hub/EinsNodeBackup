import { BadRequestException, NotFoundException } from '@nestjs/common';
import { GalleryService } from './gallery.service';
import { DriveApiError } from '../drive/drive.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { AuditLogsService } from '../audit-logs/audit-logs.service';
import type { StorageService } from '../storage/storage.service';
import type { DriveService } from '../drive/drive.service';
import type { GoogleOauthService } from '../google-oauth/google-oauth.service';
import type { PhotosPickerService } from './photos-picker.service';

describe('GalleryService (Google source flows)', () => {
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
  let storage: {
    uploadBuffer: jest.Mock;
    uploadFile: jest.Mock;
    uploadImageWithThumbnail: jest.Mock;
  };
  let drive: {
    getFolder: jest.Mock;
    listImages: jest.Mock;
    listImagesSafe: jest.Mock;
    invalidate: jest.Mock;
    sizedThumbnailUrl: jest.Mock;
    fetchFileMedia: jest.Mock;
  };
  let googleOauth: {
    exchangeCode: jest.Mock;
    refreshAccessToken: jest.Mock;
    fetchAccountEmail: jest.Mock;
    revokeToken: jest.Mock;
  };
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
    driveFolderId: null,
    driveFolderName: null,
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
      uploadImageWithThumbnail: jest.fn().mockResolvedValue({
        imageUrl: 'https://storage.googleapis.com/b/gallery/x.jpg',
        thumbnailUrl: 'https://storage.googleapis.com/b/gallery/thumbs/x.avif',
      }),
    };
    drive = {
      getFolder: jest.fn().mockResolvedValue({
        id: 'folder-1234567890',
        name: 'Event Photos',
        mimeType: 'application/vnd.google-apps.folder',
      }),
      listImages: jest.fn().mockResolvedValue([]),
      listImagesSafe: jest.fn().mockResolvedValue([]),
      invalidate: jest.fn(),
      sizedThumbnailUrl: jest.fn(),
      fetchFileMedia: jest.fn(),
    };
    googleOauth = {
      exchangeCode: jest.fn().mockResolvedValue(exchangedTokens()),
      refreshAccessToken: jest
        .fn()
        .mockResolvedValue({ token: 'access-2', expiresAt: Date.now() + 1e6 }),
      fetchAccountEmail: jest.fn().mockResolvedValue('admin@example.com'),
      revokeToken: jest.fn().mockResolvedValue(undefined),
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
      drive as unknown as DriveService,
      googleOauth as unknown as GoogleOauthService,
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
      driveFolderId: 'folder-1234567890',
      driveFolderName: 'Event Photos',
    };

    it('verifies the folder children are listable, then persists the credential', async () => {
      const pendingId = await service.createPendingSource('drive', 'code-1');
      prisma.galleryCollection.create.mockResolvedValue(
        collectionRow({
          driveFolderId: 'folder-1234567890',
          driveFolderName: 'Event Photos',
        }),
      );

      const created = await service.createDriveCollection({
        ...dto,
        pendingId,
      });

      // The loud drive.file check: children must actually be enumerable.
      expect(drive.listImages).toHaveBeenCalledWith(
        'folder-1234567890',
        'refresh-1',
        true,
      );
      const createArgs = prisma.galleryCollection.create.mock.calls[0][0] as {
        data: Record<string, unknown>;
        select: Record<string, unknown>;
      };
      expect(createArgs.data.driveRefreshToken).toBe('refresh-1');
      expect(createArgs.data.driveAccountEmail).toBe('admin@example.com');
      // The credential never leaves the backend: not in the response select…
      expect(createArgs.select).not.toHaveProperty('driveRefreshToken');
      expect(created).not.toHaveProperty('driveRefreshToken');
      // …and not in the audit snapshot.
      const snapshot = auditLogs.createLog.mock.calls[0][5] as {
        after: Record<string, unknown>;
      };
      expect(snapshot.after).not.toHaveProperty('driveRefreshToken');

      // The pending authorization is single-use.
      await expect(service.getPendingSource(pendingId)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('rejects (and keeps the pending entry retryable) when the folder is not readable', async () => {
      const pendingId = await service.createPendingSource('drive', 'code-1');
      drive.listImages.mockRejectedValue(new DriveApiError(403, 'nope'));

      await expect(
        service.createDriveCollection({ ...dto, pendingId }),
      ).rejects.toThrow(BadRequestException);
      expect(prisma.galleryCollection.create).not.toHaveBeenCalled();
      await expect(service.getPendingSource(pendingId)).resolves.toBeDefined();
    });

    it('rejects a Photos pending id', async () => {
      const pendingId = await service.createPendingSource('photos', 'code-1');
      await expect(
        service.createDriveCollection({ ...dto, pendingId }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('rebindDriveSource', () => {
    it('re-points the collection and discards (never revokes) the replaced grant', async () => {
      prisma.galleryCollection.findUnique.mockResolvedValue(
        collectionRow({
          driveFolderId: 'old-folder-12345',
          driveFolderName: 'Old',
          driveRefreshToken: 'refresh-old',
        }),
      );
      prisma.galleryCollection.update.mockResolvedValue(
        collectionRow({
          driveFolderId: 'folder-1234567890',
          driveFolderName: 'Event Photos',
        }),
      );
      const pendingId = await service.createPendingSource('drive', 'code-1');

      await service.rebindDriveSource('col-1', {
        pendingId,
        driveFolderId: 'folder-1234567890',
        driveFolderName: 'Event Photos',
      });

      expect(drive.invalidate).toHaveBeenCalledWith('old-folder-12345');
      // Never revoke: revocation kills the whole app↔account grant.
      expect(googleOauth.revokeToken).not.toHaveBeenCalled();
      const updateArgs = prisma.galleryCollection.update.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };
      expect(updateArgs.data.driveRefreshToken).toBe('refresh-1');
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

    it('imports picked photos into GCS as ordinary items, skipping videos, then cleans up', async () => {
      photosPicker.listMediaItems.mockResolvedValue([
        {
          id: 'm1',
          type: 'PHOTO',
          mediaFile: { baseUrl: 'https://lh3/b1', filename: 'a.jpg' },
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
      expect(result).not.toHaveProperty('driveRefreshToken');
      expect(photosPicker.downloadImage).toHaveBeenCalledTimes(2);
      expect(storage.uploadImageWithThumbnail).toHaveBeenCalledTimes(2);
      expect(prisma.galleryItem.create).toHaveBeenCalledTimes(2);
      const itemArgs = prisma.galleryItem.create.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };
      expect(itemArgs.data).toMatchObject({
        collectionId: 'col-1',
        caption: 'a',
        sortOrder: 0,
      });
      // Ephemeral by design: session deleted, pending gone, nothing revoked
      // (revocation kills the whole app↔account grant).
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

  describe('device uploads', () => {
    const multerFile = (originalname: string) =>
      ({
        originalname,
        mimetype: 'image/jpeg',
        buffer: Buffer.from('img'),
      }) as unknown as Express.Multer.File;

    it('creates a source-less collection (no Google fields)', async () => {
      prisma.galleryCollection.create.mockResolvedValue(collectionRow());

      const created = await service.createUploadCollection({
        title: 'Homecoming',
      });

      const createArgs = prisma.galleryCollection.create.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };
      expect(createArgs.data).not.toHaveProperty('driveRefreshToken');
      expect(createArgs.data).not.toHaveProperty('driveFolderId');
      expect(created).not.toHaveProperty('driveRefreshToken');
      expect(auditLogs.createLog).toHaveBeenCalled();
    });

    it('appends uploaded photos after the existing items, captioned by filename', async () => {
      prisma.galleryCollection.findUnique.mockResolvedValue({
        id: 'col-1',
        title: 'Homecoming',
        _count: { items: 3 },
      });

      const result = await service.addUploadedPhotos('col-1', [
        multerFile('IMG_0001.jpg'),
        multerFile('IMG_0002.jpg'),
      ]);

      expect(result).toEqual({
        collectionId: 'col-1',
        uploaded: 2,
        skipped: 0,
      });
      expect(prisma.galleryItem.create).toHaveBeenCalledTimes(2);
      const firstItem = prisma.galleryItem.create.mock.calls[0][0] as {
        data: Record<string, unknown>;
      };
      expect(firstItem.data).toMatchObject({
        collectionId: 'col-1',
        caption: 'IMG_0001',
        sortOrder: 3,
        thumbnailUrl: 'https://storage.googleapis.com/b/gallery/thumbs/x.avif',
      });
    });

    it('skips individual upload failures instead of aborting the batch', async () => {
      prisma.galleryCollection.findUnique.mockResolvedValue({
        id: 'col-1',
        title: 'Homecoming',
        _count: { items: 0 },
      });
      storage.uploadImageWithThumbnail
        .mockRejectedValueOnce(new Error('GCS down'))
        .mockResolvedValueOnce({
          imageUrl: 'https://storage.googleapis.com/b/gallery/x.jpg',
          thumbnailUrl: null,
        });

      const result = await service.addUploadedPhotos('col-1', [
        multerFile('a.jpg'),
        multerFile('b.jpg'),
      ]);
      expect(result).toEqual({
        collectionId: 'col-1',
        uploaded: 1,
        skipped: 1,
      });
    });

    it('404s on an unknown collection', async () => {
      await expect(
        service.addUploadedPhotos('nope', [multerFile('a.jpg')]),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
