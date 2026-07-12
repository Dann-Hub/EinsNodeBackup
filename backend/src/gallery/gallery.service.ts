import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Readable } from 'stream';
import type { ReadableStream as WebReadableStream } from 'stream/web';
import type { Request, Response } from 'express';

import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import {
  DriveApiError,
  DriveService,
  type DriveFile,
} from '../drive/drive.service';
import { GoogleOauthService } from '../google-oauth/google-oauth.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

import { CreateGalleryItemDto } from './dto/create-gallery-item.dto';
import { UpdateGalleryItemDto } from './dto/update-gallery-item.dto';
import { CreateGalleryCollectionDto } from './dto/create-gallery-collection.dto';
import { UpdateGalleryCollectionDto } from './dto/update-gallery-collection.dto';

const itemsOrder = [
  { sortOrder: 'asc' as const },
  { createdAt: 'asc' as const },
];
const collectionsOrder = [
  { sortOrder: 'asc' as const },
  { eventDate: 'desc' as const },
  { createdAt: 'desc' as const },
];

// Browser-facing path (relative to the API base) that proxies a Drive photo;
// the frontend prefixes it with its own API base URL.
const drivePhotoPath = (fileId: string) => `/gallery/drive/${fileId}`;

// Maps a Drive file to the same shape as a GalleryItem row so the public
// pages render both sources identically.
const drivePhotoItem = (file: DriveFile, index: number) => ({
  id: file.id,
  caption: file.name.replace(/\.[^.]+$/, ''),
  imageUrl: drivePhotoPath(file.id),
  sortOrder: index,
  source: 'drive' as const,
});

@Injectable()
export class GalleryService {
  private readonly logger = new Logger(GalleryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly storage: StorageService,
    private readonly drive: DriveService,
    private readonly googleOauth: GoogleOauthService,
  ) {}

  private logAudit(
    action: string,
    actor: AuthUser | undefined,
    entityId: string,
    description: string,
    snapshots?: { before?: unknown; after?: unknown },
    req?: Request,
    entityType = 'GALLERY_ITEM',
  ) {
    void this.auditLogs
      .createLog(
        action,
        entityType,
        actor,
        entityId,
        description,
        snapshots,
        req,
      )
      .catch((err: unknown) =>
        this.logger.error('Audit Log failed', String(err)),
      );
  }

  // PUBLIC: homepage gallery preview — legacy uploaded items first, then
  // photos pulled live from the newest published Drive-backed collections
  async findAll() {
    const items = await this.prisma.galleryItem.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });

    const limit = 12;
    if (items.length >= limit) return items;

    const driveCollections = await this.prisma.galleryCollection.findMany({
      where: { published: true, driveFolderId: { not: null } },
      orderBy: collectionsOrder,
      select: { driveFolderId: true },
      take: 3,
    });

    const drivePhotos: ReturnType<typeof drivePhotoItem>[] = [];
    for (const c of driveCollections) {
      if (items.length + drivePhotos.length >= limit) break;
      const files = await this.drive.listImagesSafe(c.driveFolderId!);
      drivePhotos.push(
        ...files
          .slice(0, limit - items.length - drivePhotos.length)
          .map(drivePhotoItem),
      );
    }

    return [...items, ...drivePhotos];
  }

  // PUBLIC: proxies a gallery photo with Content-Disposition: attachment so
  // the lightbox download button saves the file instead of opening it. Only
  // URLs that exist in the gallery tables (or the Unsplash demo host, while
  // the gallery is empty) are served — this is not an open proxy.
  async streamDownload(src: string, res: Response) {
    if (!src) {
      throw new BadRequestException('Missing src');
    }
    let url: URL;
    try {
      url = new URL(src);
    } catch {
      throw new BadRequestException('Invalid src URL');
    }
    if (url.protocol !== 'https:') {
      throw new BadRequestException('Only https sources are supported');
    }

    const isDemo = url.hostname === 'images.unsplash.com';
    if (!isDemo) {
      const known =
        (await this.prisma.galleryItem.findFirst({
          where: { imageUrl: src },
          select: { id: true },
        })) ??
        (await this.prisma.galleryCollection.findFirst({
          where: { coverImageUrl: src },
          select: { id: true },
        }));
      if (!known) {
        throw new NotFoundException('Unknown gallery image');
      }
    }

    const upstream = await fetch(src).catch(() => null);
    if (!upstream?.ok || !upstream.body) {
      throw new BadGatewayException('Could not fetch the image');
    }

    const contentType =
      upstream.headers.get('content-type') ?? 'application/octet-stream';
    const ext = contentType.includes('png')
      ? 'png'
      : contentType.includes('webp')
        ? 'webp'
        : 'jpg';
    const base =
      url.pathname
        .split('/')
        .pop()
        ?.replace(/[^\w.-]/g, '') || 'photo';
    const filename = base.includes('.') ? base : `${base}.${ext}`;

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    Readable.fromWeb(upstream.body as WebReadableStream).pipe(res);
  }

  // A Drive file is only served if it lives in one of the linked collection
  // folders — this keeps the photo proxy from becoming an open Drive proxy.
  private async findDriveFile(fileId: string): Promise<DriveFile | null> {
    const collections = await this.prisma.galleryCollection.findMany({
      where: { driveFolderId: { not: null } },
      select: { driveFolderId: true },
    });
    for (const c of collections) {
      const files = await this.drive.listImagesSafe(c.driveFolderId!);
      const hit = files.find((f) => f.id === fileId);
      if (hit) return hit;
    }
    return null;
  }

  // PUBLIC: streams a photo out of a linked Drive folder. `width` serves a
  // resized thumbnail (falling back to the original bytes), `download` adds
  // Content-Disposition: attachment for the lightbox download button.
  async streamDrivePhoto(
    fileId: string,
    opts: { width?: number; download?: boolean },
    res: Response,
  ) {
    if (!/^[\w-]{10,}$/.test(fileId)) {
      throw new BadRequestException('Invalid photo id');
    }
    const file = await this.findDriveFile(fileId);
    if (!file) {
      throw new NotFoundException('Unknown gallery photo');
    }

    const width = opts.width
      ? Math.min(2400, Math.max(100, Math.floor(opts.width)))
      : undefined;

    // Sized requests: send the browser straight to Google's CDN instead of
    // proxying the bytes through this process — that's the difference
    // between one Node instance streaming 600 grid thumbnails and the
    // browser fetching them from lh3.googleusercontent.com in parallel.
    // The signed link is short-lived, but the redirect is minted from the
    // listing cache (5-min TTL), so the target is always fresh; cache the
    // redirect itself no longer than that.
    if (width && !opts.download) {
      const sized = this.drive.sizedThumbnailUrl(file, width);
      if (sized) {
        res.setHeader('Cache-Control', 'public, max-age=300');
        res.redirect(sized);
        return;
      }
    }

    let upstream: Awaited<ReturnType<DriveService['fetchFileMedia']>>;
    try {
      upstream = await this.drive.fetchFileMedia(fileId);
    } catch (err) {
      this.logger.error(`Drive photo fetch failed: ${String(err)}`);
      throw new BadGatewayException(
        'Could not fetch the photo from Google Drive',
      );
    }

    res.setHeader(
      'Content-Type',
      upstream.headers.get('content-type') ?? file.mimeType ?? 'image/jpeg',
    );
    const length = upstream.headers.get('content-length');
    if (length) res.setHeader('Content-Length', length);
    // Originals are effectively immutable per fileId — cache a day.
    res.setHeader('Cache-Control', 'public, max-age=86400');
    if (opts.download) {
      const safe = file.name.replace(/[^\w.\- ]/g, '').trim() || 'photo.jpg';
      res.setHeader('Content-Disposition', `attachment; filename="${safe}"`);
    }
    Readable.fromWeb(upstream.body as WebReadableStream).pipe(res);
  }

  // Resolves cover + photo count for a collection, folding in the live Drive
  // listing when the collection is folder-backed.
  private async collectionSummary<
    T extends {
      driveFolderId: string | null;
      coverImageUrl: string | null;
      items: { imageUrl: string }[];
      _count: { items: number };
    },
  >({ items, _count, ...c }: T) {
    const driveFiles = c.driveFolderId
      ? await this.drive.listImagesSafe(c.driveFolderId)
      : [];
    return {
      ...c,
      coverImageUrl:
        c.coverImageUrl ??
        items[0]?.imageUrl ??
        (driveFiles[0] ? drivePhotoPath(driveFiles[0].id) : null),
      photoCount: _count.items + driveFiles.length,
    };
  }

  // PUBLIC: the /gallery collections index — published only, cover falls back
  // to the collection's first photo
  async findCollections() {
    const collections = await this.prisma.galleryCollection.findMany({
      where: { published: true },
      orderBy: collectionsOrder,
      include: {
        items: { orderBy: itemsOrder, take: 1, select: { imageUrl: true } },
        _count: { select: { items: true } },
      },
    });
    return Promise.all(collections.map((c) => this.collectionSummary(c)));
  }

  // PUBLIC: one collection with all of its photos (legacy uploads + the live
  // Drive folder listing), for /gallery/[slug]
  async findCollectionBySlug(slug: string) {
    const collection = await this.prisma.galleryCollection.findFirst({
      where: { slug, published: true },
      include: { items: { orderBy: itemsOrder } },
    });
    if (!collection) {
      throw new NotFoundException(`Gallery collection "${slug}" not found`);
    }
    const driveFiles = collection.driveFolderId
      ? await this.drive.listImagesSafe(collection.driveFolderId)
      : [];
    const items = [
      ...collection.items,
      ...driveFiles.map((f, i) =>
        drivePhotoItem(f, collection.items.length + i),
      ),
    ];
    return {
      ...collection,
      items,
      coverImageUrl: collection.coverImageUrl ?? items[0]?.imageUrl ?? null,
    };
  }

  // ADMIN: every collection (drafts included) with photo counts
  async findCollectionsAdmin() {
    const collections = await this.prisma.galleryCollection.findMany({
      orderBy: collectionsOrder,
      include: {
        items: { orderBy: itemsOrder, take: 1, select: { imageUrl: true } },
        _count: { select: { items: true } },
      },
    });
    return Promise.all(collections.map((c) => this.collectionSummary(c)));
  }

  private async uniqueSlug(title: string) {
    const base =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-+|-+$)/g, '') || 'collection';
    let slug = base;
    for (let n = 2; ; n++) {
      const clash = await this.prisma.galleryCollection.findUnique({
        where: { slug },
        select: { id: true },
      });
      if (!clash) return slug;
      slug = `${base}-${n}`;
    }
  }

  // The caller's connected Google accounts for Drive access — owner-scoped,
  // so nobody sees connections other users made (ownerless legacy rows
  // excepted). The service account fallback is never surfaced here.
  async getDriveStatus(forUserId?: string) {
    const status = await this.googleOauth.getStatus(forUserId);
    return {
      connected: status.connected,
      email: status.email,
      accounts: status.accounts,
    };
  }

  // Resolves a pasted folder link/ID and verifies the backend can read it,
  // turning Drive errors into actionable messages for the admin.
  private async resolveDriveFolder(input: string) {
    const folderId = this.drive.extractFolderId(input);
    if (!folderId) {
      throw new BadRequestException(
        'That does not look like a Google Drive folder link or ID.',
      );
    }
    try {
      const folder = await this.drive.getFolder(folderId);
      if (folder.mimeType !== 'application/vnd.google-apps.folder') {
        throw new BadRequestException(
          'That Drive link points to a file — paste a folder link instead.',
        );
      }
      return folder;
    } catch (err) {
      if (err instanceof DriveApiError) {
        if (err.status === 403 || err.status === 404) {
          const status = await this.googleOauth.getStatus();
          throw new BadRequestException(
            status.connected
              ? `None of the connected Google accounts can access that folder — use a folder one of them can view, or connect the account that owns it.`
              : 'Connect a Google account first (button above), then try again.',
          );
        }
        this.logger.error(`Drive folder check failed: ${err.message}`);
        throw new BadGatewayException(
          'Google Drive is not reachable right now — try again shortly.',
        );
      }
      throw err;
    }
  }

  async createCollection(
    dto: CreateGalleryCollectionDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const folder = await this.resolveDriveFolder(dto.driveFolder);

    const collection = await this.prisma.galleryCollection.create({
      data: {
        title: dto.title,
        slug: await this.uniqueSlug(dto.title),
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
        sortOrder: dto.sortOrder ?? 0,
        driveFolderId: folder.id,
        driveFolderName: folder.name,
      },
    });

    this.logger.log(`Gallery collection created: ${collection.id}`);
    this.logAudit(
      'CREATE',
      actor,
      collection.id,
      `Created gallery collection "${collection.title}"`,
      { after: collection },
      req,
      'GALLERY_COLLECTION',
    );

    return collection;
  }

  async updateCollection(
    id: string,
    dto: UpdateGalleryCollectionDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const before = await this.prisma.galleryCollection.findUnique({
      where: { id },
    });
    if (!before) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    const { eventDate, title, driveFolder, ...rest } = dto;
    const folder = driveFolder
      ? await this.resolveDriveFolder(driveFolder)
      : null;
    const updated = await this.prisma.galleryCollection.update({
      where: { id },
      data: {
        ...rest,
        ...(title !== undefined && { title }),
        ...(eventDate !== undefined && {
          eventDate: eventDate ? new Date(eventDate) : null,
        }),
        ...(folder && {
          driveFolderId: folder.id,
          driveFolderName: folder.name,
        }),
      },
    });
    if (folder && before.driveFolderId && before.driveFolderId !== folder.id) {
      this.drive.invalidate(before.driveFolderId);
    }

    this.logAudit(
      'UPDATE',
      actor,
      id,
      `Updated gallery collection "${updated.title}"`,
      { before, after: updated },
      req,
      'GALLERY_COLLECTION',
    );

    return updated;
  }

  async removeCollection(id: string, actor?: AuthUser, req?: Request) {
    const before = await this.prisma.galleryCollection.findUnique({
      where: { id },
      include: { _count: { select: { items: true } } },
    });
    if (!before) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    // Cascades to the collection's GalleryItem rows; GCS objects are left in
    // place (no delete API on StorageService), matching photo removal.
    await this.prisma.galleryCollection.delete({ where: { id } });

    this.logAudit(
      'DELETE',
      actor,
      id,
      `Removed gallery collection "${before.title}" (${before._count.items} photos)`,
      { before },
      req,
      'GALLERY_COLLECTION',
    );
  }

  async create(
    dto: CreateGalleryItemDto,
    file: Express.Multer.File,
    actor?: AuthUser,
    req?: Request,
  ) {
    if (dto.collectionId) {
      const collection = await this.prisma.galleryCollection.findUnique({
        where: { id: dto.collectionId },
        select: { id: true },
      });
      if (!collection) {
        throw new BadRequestException(
          `Gallery collection ${dto.collectionId} not found`,
        );
      }
    }

    const imageUrl = await this.storage.uploadFile(file, 'gallery');
    const item = await this.prisma.galleryItem.create({
      data: { ...dto, imageUrl },
    });

    this.logger.log(`Gallery item created: ${item.id}`);
    this.logAudit(
      'CREATE',
      actor,
      item.id,
      `Added gallery photo "${item.caption}"`,
      { after: item },
      req,
    );

    return item;
  }

  async update(
    id: string,
    dto: UpdateGalleryItemDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const before = await this.prisma.galleryItem.findUnique({ where: { id } });
    if (!before) {
      throw new NotFoundException(`Gallery item ${id} not found`);
    }

    if (dto.collectionId) {
      const collection = await this.prisma.galleryCollection.findUnique({
        where: { id: dto.collectionId },
        select: { id: true },
      });
      if (!collection) {
        throw new BadRequestException(
          `Gallery collection ${dto.collectionId} not found`,
        );
      }
    }

    const updated = await this.prisma.galleryItem.update({
      where: { id },
      data: dto,
    });

    this.logAudit(
      'UPDATE',
      actor,
      id,
      `Updated gallery photo "${updated.caption}"`,
      { before, after: updated },
      req,
    );

    return updated;
  }

  async remove(id: string, actor?: AuthUser, req?: Request) {
    const before = await this.prisma.galleryItem.findUnique({ where: { id } });
    if (!before) {
      throw new NotFoundException(`Gallery item ${id} not found`);
    }

    // The GCS object is left in place (no delete API on StorageService);
    // only the listing row is removed.
    await this.prisma.galleryItem.delete({ where: { id } });

    this.logAudit(
      'DELETE',
      actor,
      id,
      `Removed gallery photo "${before.caption}"`,
      { before },
      req,
    );
  }
}
