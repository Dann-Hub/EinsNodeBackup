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
import {
  DriveApiError,
  DriveService,
  type DriveFile,
} from '../drive/drive.service';
import { GoogleOauthService } from '../google-oauth/google-oauth.service';
import { PhotosPickerService, durationToMs } from './photos-picker.service';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

import { CreateGalleryItemDto } from './dto/create-gallery-item.dto';
import { UpdateGalleryItemDto } from './dto/update-gallery-item.dto';
import {
  CreateDriveCollectionDto,
  CreateGalleryCollectionDto,
  CreatePhotosCollectionDto,
  DriveSourceDto,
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

// Every collection field that may leave the backend. driveRefreshToken and
// driveAccountEmail are deliberately absent — the schema promises they are
// never selected into an API response or audit snapshot; only the internal
// Drive read paths add them (and strip them again before returning).
const collectionSelect = {
  id: true,
  title: true,
  slug: true,
  category: true,
  eventDate: true,
  coverImageUrl: true,
  published: true,
  sortOrder: true,
  driveFolderId: true,
  driveFolderName: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type GallerySourceKind = 'drive' | 'photos';

// A completed Google authorization waiting for its collection. Held in
// memory only: it is disposable (the admin just re-runs the authorize
// step), single-process is fine for a low-traffic admin feature, and it
// keeps refresh tokens out of any table until a Drive collection actually
// stores one.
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

// Long enough to authorize, pick photos in Google's hosted UI, and confirm
// — but short enough that an abandoned credential dies quickly.
const PENDING_TTL_MS = 30 * 60 * 1000;

// Browser-facing path (relative to the API base) that proxies a Drive photo;
// the frontend prefixes it with its own API base URL.
const drivePhotoPath = (fileId: string) => `/gallery/drive/${fileId}`;

// Maps a Drive file to the same shape as a GalleryItem row so the public
// pages render both sources identically.
const drivePhotoItem = (file: DriveFile, index: number) => ({
  id: file.id,
  caption: file.name.replace(/\.[^.]+$/, ''),
  imageUrl: drivePhotoPath(file.id),
  // Drive photos get sized renditions via ?sz= on the proxy path instead
  // of a stored AVIF thumbnail.
  thumbnailUrl: null,
  sortOrder: index,
  source: 'drive' as const,
});

@Injectable()
export class GalleryService {
  private readonly logger = new Logger(GalleryService.name);

  private readonly pendingSources = new Map<string, PendingSource>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
    private readonly storage: StorageService,
    private readonly drive: DriveService,
    private readonly googleOauth: GoogleOauthService,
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
  // Pending Google authorizations (the authorize → pick → create handoff)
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
      const session = await this.photosPicker.createSession(tokens.accessToken);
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

  // PUBLIC: homepage gallery preview — uploaded/imported items first, then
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
      select: { driveFolderId: true, driveRefreshToken: true },
      take: 3,
    });

    const drivePhotos: ReturnType<typeof drivePhotoItem>[] = [];
    for (const c of driveCollections) {
      if (items.length + drivePhotos.length >= limit) break;
      if (!c.driveRefreshToken) continue;
      const files = await this.drive.listImagesSafe(
        c.driveFolderId!,
        c.driveRefreshToken,
      );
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
  // Returns the owning collection's credential along with the file.
  private async findDriveFile(
    fileId: string,
  ): Promise<{ file: DriveFile; refreshToken: string } | null> {
    const collections = await this.prisma.galleryCollection.findMany({
      where: { driveFolderId: { not: null } },
      select: { driveFolderId: true, driveRefreshToken: true },
    });
    for (const c of collections) {
      if (!c.driveRefreshToken) continue;
      const files = await this.drive.listImagesSafe(
        c.driveFolderId!,
        c.driveRefreshToken,
      );
      const hit = files.find((f) => f.id === fileId);
      if (hit) return { file: hit, refreshToken: c.driveRefreshToken };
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
    const found = await this.findDriveFile(fileId);
    if (!found) {
      throw new NotFoundException('Unknown gallery photo');
    }
    const { file, refreshToken } = found;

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
      upstream = await this.drive.fetchFileMedia(fileId, refreshToken);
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
  // listing when the collection is folder-backed. Strips the credential the
  // caller had to select for the listing.
  private async collectionSummary<
    T extends {
      driveFolderId: string | null;
      driveRefreshToken: string | null;
      coverImageUrl: string | null;
      items: { imageUrl: string; thumbnailUrl: string | null }[];
      _count: { items: number };
    },
  >({ items, _count, driveRefreshToken, ...c }: T) {
    const driveFiles =
      c.driveFolderId && driveRefreshToken
        ? await this.drive.listImagesSafe(c.driveFolderId, driveRefreshToken)
        : [];
    return {
      ...c,
      // Card-sized context, so the first photo's AVIF thumbnail beats its
      // multi-MB original when no explicit cover is set.
      coverImageUrl:
        c.coverImageUrl ??
        items[0]?.thumbnailUrl ??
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
      select: {
        ...collectionSelect,
        driveRefreshToken: true,
        items: {
          orderBy: itemsOrder,
          take: 1,
          select: { imageUrl: true, thumbnailUrl: true },
        },
        _count: { select: { items: true } },
      },
    });
    return Promise.all(collections.map((c) => this.collectionSummary(c)));
  }

  // PUBLIC: one collection with all of its photos (uploaded/imported items +
  // the live Drive folder listing), for /gallery/[slug]
  async findCollectionBySlug(slug: string) {
    const collection = await this.prisma.galleryCollection.findFirst({
      where: { slug, published: true },
      select: {
        ...collectionSelect,
        driveRefreshToken: true,
        items: { orderBy: itemsOrder },
      },
    });
    if (!collection) {
      throw new NotFoundException(`Gallery collection "${slug}" not found`);
    }
    const { driveRefreshToken, ...pub } = collection;
    const driveFiles =
      pub.driveFolderId && driveRefreshToken
        ? await this.drive.listImagesSafe(pub.driveFolderId, driveRefreshToken)
        : [];
    const items = [
      ...pub.items,
      ...driveFiles.map((f, i) => drivePhotoItem(f, pub.items.length + i)),
    ];
    return {
      ...pub,
      items,
      coverImageUrl: pub.coverImageUrl ?? items[0]?.imageUrl ?? null,
    };
  }

  // ADMIN: every collection (drafts included) with photo counts
  async findCollectionsAdmin() {
    const collections = await this.prisma.galleryCollection.findMany({
      orderBy: collectionsOrder,
      select: {
        ...collectionSelect,
        driveRefreshToken: true,
        items: {
          orderBy: itemsOrder,
          take: 1,
          select: { imageUrl: true, thumbnailUrl: true },
        },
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

  // ---------------------------------------------------------------------
  // Collection creation / source binding
  // ---------------------------------------------------------------------

  /**
   * Verifies the pending drive.readonly credential can read the picked
   * folder and enumerate its children, failing loudly at create time
   * instead of silently rendering an empty gallery later. (An empty
   * listing is fine — the folder is listed live, so photos added later
   * appear automatically.) The fresh listing also warms the cache.
   */
  private async verifyDriveFolder(folderId: string, refreshToken: string) {
    try {
      const folder = await this.drive.getFolder(folderId, refreshToken);
      if (folder.mimeType !== 'application/vnd.google-apps.folder') {
        throw new BadRequestException(
          'The picked Drive item is not a folder — pick a folder instead.',
        );
      }
      await this.drive.listImages(folderId, refreshToken, true);
      return folder;
    } catch (err) {
      if (err instanceof DriveApiError) {
        if (err.status === 403 || err.status === 404) {
          throw new BadRequestException(
            'The authorized Google account cannot read that folder — re-run the Google Drive step and pick the folder again.',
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

  async createDriveCollection(
    dto: CreateDriveCollectionDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const pending = this.requirePendingSource(dto.pendingId, 'drive');
    const folder = await this.verifyDriveFolder(
      dto.driveFolderId,
      pending.refreshToken,
    );

    const collection = await this.prisma.galleryCollection.create({
      data: {
        title: dto.title,
        slug: await this.uniqueSlug(dto.title),
        category: dto.category ?? null,
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
        sortOrder: dto.sortOrder ?? 0,
        driveFolderId: folder.id,
        driveFolderName: folder.name,
        driveRefreshToken: pending.refreshToken,
        driveAccountEmail: pending.email,
      },
      select: collectionSelect,
    });
    this.pendingSources.delete(dto.pendingId);

    this.logger.log(`Gallery collection created from Drive: ${collection.id}`);
    this.logAudit(
      'CREATE',
      actor,
      collection.id,
      `Created gallery collection "${collection.title}" from Drive folder "${folder.name}"`,
      { after: collection },
      req,
      'GALLERY_COLLECTION',
    );

    return collection;
  }

  /** Points an existing collection at a newly authorized Drive folder. */
  async rebindDriveSource(
    id: string,
    dto: DriveSourceDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const before = await this.prisma.galleryCollection.findUnique({
      where: { id },
      select: { ...collectionSelect, driveRefreshToken: true },
    });
    if (!before) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    const pending = this.requirePendingSource(dto.pendingId, 'drive');
    const folder = await this.verifyDriveFolder(
      dto.driveFolderId,
      pending.refreshToken,
    );

    const updated = await this.prisma.galleryCollection.update({
      where: { id },
      data: {
        driveFolderId: folder.id,
        driveFolderName: folder.name,
        driveRefreshToken: pending.refreshToken,
        driveAccountEmail: pending.email,
      },
      select: collectionSelect,
    });
    this.pendingSources.delete(dto.pendingId);

    if (before.driveFolderId && before.driveFolderId !== folder.id) {
      this.drive.invalidate(before.driveFolderId);
    }
    // The replaced refresh token is simply discarded — never revoked at
    // Google: revocation kills the whole app↔account grant, which would
    // break every other collection the same account authorized.

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { driveRefreshToken: _omit, ...beforeSnapshot } = before;
    this.logAudit(
      'UPDATE',
      actor,
      id,
      `Re-linked gallery collection "${updated.title}" to Drive folder "${folder.name}"`,
      { before: beforeSnapshot, after: updated },
      req,
      'GALLERY_COLLECTION',
    );

    return updated;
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
        category: dto.category ?? null,
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
        sortOrder: dto.sortOrder ?? 0,
      },
      select: collectionSelect,
    });

    // One-time import: the photos become ordinary GalleryItem rows backed
    // by GCS, indistinguishable from manual uploads. Individual failures
    // are skipped, not fatal — the admin sees the counts and can re-pick.
    let imported = 0;
    let skipped = 0;
    for (const [index, photo] of photos.entries()) {
      try {
        accessToken = await this.pendingAccessToken(pending);
        // Sized rendition, not the original: Google transcodes HEIC (which
        // browsers can't render) to JPEG/WebP on this path.
        const { buffer, contentType } = await this.photosPicker.downloadImage(
          accessToken,
          photo.mediaFile!.baseUrl!,
        );
        const type = contentType ?? 'image/jpeg';
        const ext = type.includes('png')
          ? '.png'
          : type.includes('webp')
            ? '.webp'
            : '.jpg';
        const base = (
          photo.mediaFile?.filename || `photo-${index + 1}`
        ).replace(/\.[^.]+$/, '');
        const filename = base + ext;
        const { imageUrl, thumbnailUrl } =
          await this.storage.uploadImageWithThumbnail(
            buffer,
            type,
            filename,
            'gallery',
          );
        await this.prisma.galleryItem.create({
          data: {
            caption: filename.replace(/\.[^.]+$/, ''),
            imageUrl,
            thumbnailUrl,
            sortOrder: index,
            collectionId: collection.id,
          },
        });
        imported++;
      } catch (err) {
        skipped++;
        this.logger.error(
          `Photos import failed for item ${photo.id}: ${String(err)}`,
        );
      }
    }

    // Nothing Photos-related is kept: the session dies with the import and
    // the refresh token is discarded (not revoked — revocation is per
    // app↔account grant and would break the Drive collections' tokens).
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

  /**
   * Creates a collection with no Google source — its photos arrive from
   * the admin's device through addUploadedPhotos, as ordinary GCS-backed
   * GalleryItem rows (the same shape a Photos import produces).
   */
  async createUploadCollection(
    dto: CreateGalleryCollectionDto,
    actor?: AuthUser,
    req?: Request,
  ) {
    const collection = await this.prisma.galleryCollection.create({
      data: {
        title: dto.title,
        slug: await this.uniqueSlug(dto.title),
        category: dto.category ?? null,
        eventDate: dto.eventDate ? new Date(dto.eventDate) : null,
        sortOrder: dto.sortOrder ?? 0,
      },
      select: collectionSelect,
    });

    this.logger.log(`Gallery collection created for uploads: ${collection.id}`);
    this.logAudit(
      'CREATE',
      actor,
      collection.id,
      `Created gallery collection "${collection.title}" for device uploads`,
      { after: collection },
      req,
      'GALLERY_COLLECTION',
    );

    return collection;
  }

  /** Uploads a batch of device photos into a collection, appended in order. */
  async addUploadedPhotos(
    id: string,
    files: Express.Multer.File[],
    actor?: AuthUser,
    req?: Request,
  ) {
    const collection = await this.prisma.galleryCollection.findUnique({
      where: { id },
      select: { id: true, title: true, _count: { select: { items: true } } },
    });
    if (!collection) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    // Individual failures are skipped, not fatal — the admin sees the
    // counts and can retry the missing photos (same policy as the Photos
    // import loop).
    let uploaded = 0;
    let skipped = 0;
    for (const file of files) {
      try {
        const { imageUrl, thumbnailUrl } =
          await this.storage.uploadImageWithThumbnail(
            file.buffer,
            file.mimetype,
            file.originalname,
            'gallery',
          );
        await this.prisma.galleryItem.create({
          data: {
            caption: file.originalname.replace(/\.[^.]+$/, ''),
            imageUrl,
            thumbnailUrl,
            sortOrder: collection._count.items + uploaded,
            collectionId: collection.id,
          },
        });
        uploaded++;
      } catch (err) {
        skipped++;
        this.logger.error(
          `Gallery upload failed for "${file.originalname}": ${String(err)}`,
        );
      }
    }

    this.logger.log(
      `Gallery photos uploaded to ${collection.id}: ${uploaded} uploaded, ${skipped} skipped`,
    );
    this.logAudit(
      'CREATE',
      actor,
      collection.id,
      `Uploaded ${uploaded} photo${uploaded === 1 ? '' : 's'} to gallery collection "${collection.title}"${skipped ? ` (${skipped} failed)` : ''}`,
      { after: { collectionId: collection.id, uploaded, skipped } },
      req,
      'GALLERY_COLLECTION',
    );

    return { collectionId: collection.id, uploaded, skipped };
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
        driveRefreshToken: true,
        _count: { select: { items: true } },
      },
    });
    if (!before) {
      throw new NotFoundException(`Gallery collection ${id} not found`);
    }

    // Cascades to the collection's GalleryItem rows; GCS objects are left in
    // place (no delete API on StorageService), matching photo removal.
    await this.prisma.galleryCollection.delete({ where: { id } });

    // The stored token dies with the row — discarded, never revoked at
    // Google (revocation is per app↔account grant and would break every
    // other collection the same account authorized).
    if (before.driveFolderId) {
      this.drive.invalidate(before.driveFolderId);
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { driveRefreshToken: _omit, _count, ...beforeSnapshot } = before;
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

    const { imageUrl, thumbnailUrl } =
      await this.storage.uploadImageWithThumbnail(
        file.buffer,
        file.mimetype,
        file.originalname,
        'gallery',
      );
    const item = await this.prisma.galleryItem.create({
      data: { ...dto, imageUrl, thumbnailUrl },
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
