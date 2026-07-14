import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Readable } from 'stream';
import type { ReadableStream as WebReadableStream } from 'stream/web';
import type { Request, Response } from 'express';

import { PrismaService } from '../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import { GoogleOauthService } from '../google-oauth/google-oauth.service';
import { DriveImportService } from './drive-import.service';
import { PhotosPickerService, durationToMs } from './photos-picker.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

import { CreateGalleryItemDto } from './dto/create-gallery-item.dto';
import { UpdateGalleryItemDto } from './dto/update-gallery-item.dto';
import {
  CreateDriveCollectionDto,
  CreatePhotosCollectionDto,
  DriveImportDto,
} from './dto/create-gallery-collection.dto';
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

const collectionSelect = {
  id: true,
  title: true,
  slug: true,
  eventDate: true,
  coverImageUrl: true,
  published: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type GallerySourceKind = 'drive' | 'photos';

// A completed Google authorization waiting for its import. Held in memory
// only: it is disposable (the admin just re-runs the authorize step),
// single-process is fine for a low-traffic admin feature, and nothing
// Google-related is ever persisted — photos are imported once into GCS and
// the credential is discarded.
interface PendingSource {
  kind: GallerySourceKind;
  accessToken: string;
  refreshToken: string;
  /** Epoch ms the access token expires at. */
  expiresAt: number;
  email: string | null;
  createdAt: number;
  /** Photos only: the Picker session the admin picks into. */
  sessionId?: string;
  pickerUri?: string;
  pollIntervalMs?: number;
}

// Long enough to authorize, pick photos in Google's UI, and confirm — but
// short enough that an abandoned credential dies quickly.
const PENDING_TTL_MS = 30 * 60 * 1000;

@Injectable()
export class GalleryService {
  private readonly logger = new Logger(GalleryService.name);

  private readonly pendingSources = new Map<string, PendingSource>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly storage: StorageService,
    private readonly googleOauth: GoogleOauthService,
    private readonly driveImport: DriveImportService,
    private readonly photosPicker: PhotosPickerService,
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

  // ---------------------------------------------------------------------
  // Pending Google authorizations (the authorize → pick → import handoff)
  // ---------------------------------------------------------------------

  private prunePendingSources(): void {
    const now = Date.now();
    for (const [id, entry] of this.pendingSources) {
      if (now - entry.createdAt > PENDING_TTL_MS) {
        this.pendingSources.delete(id);
      }
    }
  }

  /** A pending entry's access token, refreshed transparently if stale. */
  private async pendingAccessToken(entry: PendingSource): Promise<string> {
    if (entry.expiresAt > Date.now()) return entry.accessToken;
    const minted = await this.googleOauth.refreshAccessToken(
      entry.refreshToken,
    );
    entry.accessToken = minted.token;
    entry.expiresAt = minted.expiresAt;
    return entry.accessToken;
  }

  /**
   * Completes the OAuth callback: exchanges the code and parks the
   * credential under a random pendingId the frontend picks up. For the
   * Photos kind it also opens the Picker session the admin will pick
   * into. Returns the pendingId.
   */
  async createPendingSource(
    kind: GallerySourceKind,
    code: string,
  ): Promise<string> {
    this.prunePendingSources();
    const tokens = await this.googleOauth.exchangeCode(code);
    const email = await this.googleOauth.fetchAccountEmail(tokens.accessToken);

    const entry: PendingSource = {
      kind,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresAt: tokens.expiresAt,
      email,
      createdAt: Date.now(),
    };

    if (kind === 'photos') {
      const session = await this.photosPicker.createSession(
        tokens.accessToken,
      );
      entry.sessionId = session.id;
      entry.pickerUri = session.pickerUri;
      entry.pollIntervalMs =
        durationToMs(session.pollingConfig?.pollInterval) ?? 5000;
    }

    const pendingId = randomBytes(16).toString('hex');
    this.pendingSources.set(pendingId, entry);
    return pendingId;
  }

  private requirePendingSource(
    pendingId: string,
    kind?: GallerySourceKind,
  ): PendingSource {
    this.prunePendingSources();
    const entry = this.pendingSources.get(pendingId);
    if (!entry || (kind && entry.kind !== kind)) {
      throw new NotFoundException(
        'That Google authorization has expired — start again.',
      );
    }
    return entry;
  }

  /**
   * What the frontend needs to finish a pending authorization. Drive gets
   * a short-lived access token to open the Google Picker with (the
   * refresh token never leaves the backend); Photos gets the hosted
   * picker URL plus whether the admin has finished picking.
   */
  async getPendingSource(pendingId: string) {
    const entry = this.requirePendingSource(pendingId);
    if (entry.kind === 'drive') {
      const accessToken = await this.pendingAccessToken(entry);
      return { kind: entry.kind, email: entry.email, accessToken };
    }
    const accessToken = await this.pendingAccessToken(entry);
    const session = await this.photosPicker.getSession(
      accessToken,
      entry.sessionId as string,
    );
    return {
      kind: entry.kind,
      email: entry.email,
      pickerUri: entry.pickerUri,
      pollIntervalMs:
        durationToMs(session.pollingConfig?.pollInterval) ??
        entry.pollIntervalMs ??
        5000,
      mediaItemsSet: session.mediaItemsSet === true,
    };
  }

  // ---------------------------------------------------------------------
  // Public reads
  // ---------------------------------------------------------------------

  // PUBLIC: homepage gallery preview (flat list of photos)
  async findAll() {
    return this.prisma.galleryItem.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      take: 12,
    });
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

  // Resolves cover + photo count for a collection row.
  private collectionSummary<
    T extends {
      coverImageUrl: string | null;
      items: { imageUrl: string }[];
      _count: { items: number };
    },
  >({ items, _count, ...c }: T) {
    return {
      ...c,
      coverImageUrl: c.coverImageUrl ?? items[0]?.imageUrl ?? null,
      photoCount: _count.items,
    };
  }

  // PUBLIC: the /gallery collections index — published only, cover falls back
  // to the collection's first photo
  async findCollections() {
    const collections = await this.prisma.galleryCollection.findMany({
      where: { published: true },
      orderBy: collectionsOrder,
      select: {
        ...collectionSelect,
        items: { orderBy: itemsOrder, take: 1, select: { imageUrl: true } },
        _count: { select: { items: true } },
      },
    });
    return collections.map((c) => this.collectionSummary(c));
  }

  // PUBLIC: one collection with all of its photos, for /gallery/[slug]
  async findCollectionBySlug(slug: string) {
    const collection = await this.prisma.galleryCollection.findFirst({
      where: { slug, published: true },
      select: {
        ...collectionSelect,
        items: { orderBy: itemsOrder },
      },
    });
    if (!collection) {
      throw new NotFoundException(`Gallery collection "${slug}" not found`);
    }
    return {
      ...collection,
      coverImageUrl:
        collection.coverImageUrl ?? collection.items[0]?.imageUrl ?? null,
    };
  }

  // ADMIN: every collection (drafts included) with photo counts
  async findCollectionsAdmin() {
    const collections = await this.prisma.galleryCollection.findMany({
      orderBy: collectionsOrder,
      select: {
        ...collectionSelect,
        items: { orderBy: itemsOrder, take: 1, select: { imageUrl: true } },
        _count: { select: { items: true } },
      },
    });
    return collections.map((c) => this.collectionSummary(c));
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

  // ---------------------------------------------------------------------
  // Collection creation / imports
  // ---------------------------------------------------------------------

  /**
   * Stores one imported image as an ordinary GalleryItem. Individual
   * failures are the caller's to count — an import survives bad items.
   */
  private async importItem(
    collectionId: string,
    sortOrder: number,
    filename: string,
    contentType: string | null,
    buffer: Buffer,
  ) {
    // Converted renditions are JPEG/WebP regardless of the source name —
    // keep the stored extension in line with the actual bytes.
    const type = contentType ?? 'image/jpeg';
    const ext = type.includes('png')
      ? '.png'
      : type.includes('webp')
        ? '.webp'
        : '.jpg';
    const safeName = filename.replace(/\.[^.]+$/, '') + ext;
    const imageUrl = await this.storage.uploadBuffer(
      buffer,
      type,
      safeName,
      'gallery',
    );
    await this.prisma.galleryItem.create({
      data: {
        caption: filename.replace(/\.[^.]+$/, ''),
        imageUrl,
        sortOrder,
        collectionId,
      },
    });
  }

  /**
   * Imports the Picker-selected Drive files into a collection. drive.file
   * only grants the individually picked files (folder grants don't expose
   * children — verified empirically), so the pick IS the import scope.
   */
  private async importDriveFiles(
    pending: PendingSource,
    collectionId: string,
    fileIds: string[],
    startIndex: number,
  ): Promise<{ imported: number; skipped: number }> {
    let imported = 0;
    let skipped = 0;
    for (const [index, fileId] of fileIds.entries()) {
      try {
        const accessToken = await this.pendingAccessToken(pending);
        const meta = await this.driveImport.fetchFileMeta(accessToken, fileId);
        if (!meta.mimeType?.startsWith('image/')) {
          skipped++;
          continue;
        }
        const { buffer, contentType } = await this.driveImport.downloadImage(
          accessToken,
          meta,
        );
        await this.importItem(
          collectionId,
          startIndex + index,
          meta.name || `photo-${index + 1}.jpg`,
          contentType,
          buffer,
        );
        imported++;
      } catch (err) {
        skipped++;
        this.logger.error(
          `Drive import failed for file ${fileId}: ${String(err)}`,
        );
      }
    }
    return { imported, skipped };
  }

  async createDriveCollection(
    dto: CreateDriveCollectionDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const pending = this.requirePendingSource(dto.pendingId, 'drive');

    const collection = await this.prisma.galleryCollection.create({
      data: {
        title: dto.title,
        slug: await this.uniqueSlug(dto.title),
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
        sortOrder: dto.sortOrder ?? 0,
      },
      select: collectionSelect,
    });

    const { imported, skipped } = await this.importDriveFiles(
      pending,
      collection.id,
      dto.fileIds,
      0,
    );
    this.pendingSources.delete(dto.pendingId);

    this.logger.log(
      `Gallery collection imported from Drive: ${collection.id} (${imported} imported, ${skipped} skipped)`,
    );
    this.logAudit(
      'CREATE',
      actor,
      collection.id,
      `Created gallery collection "${collection.title}" from Google Drive (${imported} photos imported${skipped ? `, ${skipped} skipped` : ''})`,
      { after: collection },
      req,
      'GALLERY_COLLECTION',
    );

    return { ...collection, imported, skipped };
  }

  /** Imports additional Drive picks into an existing collection. */
  async importDriveIntoCollection(
    id: string,
    dto: DriveImportDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const collection = await this.prisma.galleryCollection.findUnique({
      where: { id },
      select: { ...collectionSelect, _count: { select: { items: true } } },
    });
    if (!collection) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    const pending = this.requirePendingSource(dto.pendingId, 'drive');
    const { imported, skipped } = await this.importDriveFiles(
      pending,
      id,
      dto.fileIds,
      collection._count.items,
    );
    this.pendingSources.delete(dto.pendingId);

    this.logAudit(
      'UPDATE',
      actor,
      id,
      `Imported ${imported} photo${imported === 1 ? '' : 's'} from Google Drive into "${collection.title}"${skipped ? ` (${skipped} skipped)` : ''}`,
      undefined,
      req,
      'GALLERY_COLLECTION',
    );

    const { _count, ...pub } = collection;
    return { ...pub, imported, skipped };
  }

  async createPhotosCollection(
    dto: CreatePhotosCollectionDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const pending = this.requirePendingSource(dto.pendingId, 'photos');
    let accessToken = await this.pendingAccessToken(pending);

    const session = await this.photosPicker.getSession(
      accessToken,
      pending.sessionId as string,
    );
    if (!session.mediaItemsSet) {
      throw new BadRequestException(
        'No photos have been picked yet — finish picking in the Google Photos tab first.',
      );
    }

    const mediaItems = await this.photosPicker.listMediaItems(
      accessToken,
      pending.sessionId as string,
    );
    const photos = mediaItems.filter(
      (m) => m.type !== 'VIDEO' && m.mediaFile?.baseUrl,
    );
    if (photos.length === 0) {
      throw new BadRequestException(
        'The pick contained no photos (videos are not supported).',
      );
    }

    const collection = await this.prisma.galleryCollection.create({
      data: {
        title: dto.title,
        slug: await this.uniqueSlug(dto.title),
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
        sortOrder: dto.sortOrder ?? 0,
      },
      select: collectionSelect,
    });

    let imported = 0;
    let skipped = 0;
    for (const [index, photo] of photos.entries()) {
      try {
        accessToken = await this.pendingAccessToken(pending);
        const { buffer, contentType } = await this.photosPicker.downloadImage(
          accessToken,
          photo.mediaFile!.baseUrl!,
        );
        await this.importItem(
          collection.id,
          index,
          photo.mediaFile?.filename || `photo-${index + 1}.jpg`,
          contentType,
          buffer,
        );
        imported++;
      } catch (err) {
        skipped++;
        this.logger.error(
          `Photos import failed for item ${photo.id}: ${String(err)}`,
        );
      }
    }

    // Nothing Photos-related is kept: the session dies with the import and
    // the refresh token is simply discarded. (Not revoked at Google —
    // revocation kills the whole app↔account grant.)
    await this.photosPicker.deleteSession(
      accessToken,
      pending.sessionId as string,
    );
    this.pendingSources.delete(dto.pendingId);

    this.logger.log(
      `Gallery collection imported from Google Photos: ${collection.id} (${imported} imported, ${skipped} skipped)`,
    );
    this.logAudit(
      'CREATE',
      actor,
      collection.id,
      `Created gallery collection "${collection.title}" from Google Photos (${imported} photos imported${skipped ? `, ${skipped} skipped` : ''})`,
      { after: collection },
      req,
      'GALLERY_COLLECTION',
    );

    return { ...collection, imported, skipped };
  }

  async updateCollection(
    id: string,
    dto: UpdateGalleryCollectionDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const before = await this.prisma.galleryCollection.findUnique({
      where: { id },
      select: collectionSelect,
    });
    if (!before) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    const { eventDate, title, ...rest } = dto;
    const updated = await this.prisma.galleryCollection.update({
      where: { id },
      data: {
        ...rest,
        ...(title !== undefined && { title }),
        ...(eventDate !== undefined && {
          eventDate: eventDate ? new Date(eventDate) : null,
        }),
      },
      select: collectionSelect,
    });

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
      select: {
        ...collectionSelect,
        _count: { select: { items: true } },
      },
    });
    if (!before) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    // Cascades to the collection's GalleryItem rows; GCS objects are left in
    // place (no delete API on StorageService), matching photo removal.
    await this.prisma.galleryCollection.delete({ where: { id } });

    const { _count, ...beforeSnapshot } = before;
    this.logAudit(
      'DELETE',
      actor,
      id,
      `Removed gallery collection "${before.title}" (${_count.items} photos)`,
      { before: beforeSnapshot },
      req,
      'GALLERY_COLLECTION',
    );
  }

  // ---------------------------------------------------------------------
  // Individual items
  // ---------------------------------------------------------------------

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
