import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  Res,
  Query,
  HttpCode,
  HttpStatus,
  Logger,
  ParseUUIDPipe,
  UseInterceptors,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { randomBytes } from 'crypto';
import type { Request, Response } from 'express';
import { GalleryService, type GallerySourceKind } from './gallery.service';
import {
  GALLERY_SOURCE_SCOPES,
  GoogleOauthService,
} from '../google-oauth/google-oauth.service';
import { CreateGalleryItemDto } from './dto/create-gallery-item.dto';
import { UpdateGalleryItemDto } from './dto/update-gallery-item.dto';
import {
  CreateDriveCollectionDto,
  CreateGalleryCollectionDto,
  CreatePhotosCollectionDto,
  DriveSourceDto,
} from './dto/create-gallery-collection.dto';
import { UpdateGalleryCollectionDto } from './dto/update-gallery-collection.dto';
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { imageUploadOptions } from '../storage/image-upload.options';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

// Double-submit CSRF cookie for the Google OAuth round-trip: set when we
// redirect to Google, compared against the `state` query Google echoes
// back. Scoped to the source routes so it never rides along elsewhere.
const STATE_COOKIE = 'g_src_state';
const STATE_COOKIE_PATH = '/api/gallery/source';

function stateCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    // lax is enough: Google returns via a top-level GET navigation, which
    // browsers include lax cookies on.
    sameSite: 'lax' as const,
    path: STATE_COOKIE_PATH,
    maxAge: 10 * 60 * 1000,
  };
}

@Controller('gallery')
export class GalleryController {
  private readonly logger = new Logger(GalleryController.name);

  constructor(
    private readonly galleryService: GalleryService,
    private readonly googleOauth: GoogleOauthService,
  ) {}

  private frontendUrl(): string {
    return process.env.FRONTEND_URL || 'http://localhost:3000';
  }

  // PUBLIC: the homepage gallery preview (flat list of photos)
  @Public()
  @Get()
  findAll() {
    return this.galleryService.findAll();
  }

  // PUBLIC: the /gallery collections index
  @Public()
  @Get('collections')
  findCollections() {
    return this.galleryService.findCollections();
  }

  // PUBLIC: streams a gallery photo as an attachment — cross-origin image
  // hosts (GCS, Unsplash demo) ignore the <a download> attribute, so the
  // lightbox download button points here instead
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get('download')
  download(@Query('src') src: string, @Res() res: Response) {
    return this.galleryService.streamDownload(src, res);
  }

  // ADMIN: every collection, drafts included
  @Get('admin/collections')
  @Can('gallery.manage')
  findCollectionsAdmin() {
    return this.galleryService.findCollectionsAdmin();
  }

  /**
   * Starts the per-collection Google authorization: the admin lands on
   * Google's consent screen and comes back through source/callback with a
   * pendingId. `kind` picks the follow-up flow — `drive` (folder Picker,
   * live listing) or `photos` (hosted Photos Picker, one-time import).
   */
  @Get('source/:kind/authorize')
  @Can('gallery.manage')
  authorizeSource(@Param('kind') kind: string, @Res() res: Response) {
    if (kind !== 'drive' && kind !== 'photos') {
      throw new BadRequestException('Unknown source kind');
    }
    this.googleOauth.assertConfigured();
    const state = `${kind}.${randomBytes(16).toString('hex')}`;
    res.cookie(STATE_COOKIE, state, stateCookieOptions());
    res.redirect(
      this.googleOauth.buildAuthUrl(state, GALLERY_SOURCE_SCOPES[kind]),
    );
  }

  /**
   * Google redirects here with ?code & ?state (or ?error on denial).
   * Public because the browser arrives from accounts.google.com; the
   * state cookie proves the flow was started via the admin-only route
   * above. On success the admin lands back on the gallery panel with a
   * pendingId to finish the pick with.
   */
  @Public()
  @UseGuards(OptionalJwtAuthGuard)
  @Get('source/callback')
  async sourceCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const cookies = req.cookies as Record<string, string | undefined>;
    const expectedState = cookies[STATE_COOKIE];
    res.clearCookie(STATE_COOKIE, { path: STATE_COOKIE_PATH });

    // Land the admin back on the gallery panel they started from.
    const returnTo = `${this.frontendUrl()}/dashboard/content?panel=gallery`;
    const fail = (reason: string) => {
      this.logger.warn(`Gallery source callback rejected: ${reason}`);
      res.redirect(
        `${returnTo}&google=error&reason=${encodeURIComponent(reason)}`,
      );
    };

    if (error) return fail(error);
    if (!code) return fail('missing_code');
    if (!state || !expectedState || state !== expectedState) {
      return fail('state_mismatch');
    }
    const kind = state.split('.')[0] as GallerySourceKind;
    if (kind !== 'drive' && kind !== 'photos') {
      return fail('state_mismatch');
    }

    try {
      const pendingId = await this.galleryService.createPendingSource(
        kind,
        code,
      );
      res.redirect(`${returnTo}&pending=${pendingId}&kind=${kind}`);
    } catch (err) {
      this.logger.error(
        'Gallery source authorization failed',
        err instanceof Error ? err.stack : String(err),
      );
      return fail('exchange_failed');
    }
  }

  // What the frontend needs to finish a pending authorization (Picker
  // access token for Drive, hosted-picker URL + pick status for Photos).
  @Get('source/pending/:id')
  @Can('gallery.manage')
  getPendingSource(@Param('id') id: string) {
    return this.galleryService.getPendingSource(id);
  }

  // PUBLIC: serves a photo out of a linked Drive folder. `sz` requests a
  // resized thumbnail (302 to Google's CDN — cheap), `download` streams it
  // as an attachment. Only files inside a collection's folder are served.
  // The limit must clear a whole big collection grid in one page view
  // (600+ images fire at once), and is per-client thanks to trust proxy.
  @Public()
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 2000, ttl: 60000 } })
  @Get('drive/:fileId')
  streamDrivePhoto(
    @Param('fileId') fileId: string,
    @Query('sz') sz: string | undefined,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    const width = sz ? Number(/^w?(\d+)$/.exec(sz)?.[1]) : undefined;
    return this.galleryService.streamDrivePhoto(
      fileId,
      {
        width: Number.isFinite(width) ? width : undefined,
        download: download === '1' || download === 'true',
      },
      res,
    );
  }

  // PUBLIC: one collection with its photos, for /gallery/[slug]
  @Public()
  @Get('collections/:slug')
  findCollectionBySlug(@Param('slug') slug: string) {
    return this.galleryService.findCollectionBySlug(slug);
  }

  // Creates a collection with no Google source — photos are uploaded from
  // the admin's device via POST collections/:id/photos below.
  @Post('collections')
  @Can('gallery.manage')
  @HttpCode(HttpStatus.CREATED)
  createCollection(
    @Body() dto: CreateGalleryCollectionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.galleryService.createUploadCollection(dto, user, req);
  }

  @Post('collections/drive')
  @Can('gallery.manage')
  @HttpCode(HttpStatus.CREATED)
  createDriveCollection(
    @Body() dto: CreateDriveCollectionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.galleryService.createDriveCollection(dto, user, req);
  }

  @Post('collections/photos')
  @Can('gallery.manage')
  @HttpCode(HttpStatus.CREATED)
  createPhotosCollection(
    @Body() dto: CreatePhotosCollectionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.galleryService.createPhotosCollection(dto, user, req);
  }

  // Uploads a batch of photos from the admin's device into a collection.
  // The frontend sends small batches (files are capped at 5MB each) so a
  // request stays well under Cloud Run's 32MB body limit.
  @Post('collections/:id/photos')
  @Can('gallery.manage')
  @UseInterceptors(FilesInterceptor('photos', 10, imageUploadOptions))
  @HttpCode(HttpStatus.CREATED)
  uploadCollectionPhotos(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() files: Express.Multer.File[],
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    if (!files?.length) {
      throw new BadRequestException('No files uploaded');
    }
    return this.galleryService.addUploadedPhotos(id, files, user, req);
  }

  // Re-points an existing collection at a newly authorized Drive folder.
  @Post('collections/:id/drive')
  @Can('gallery.manage')
  rebindDriveSource(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DriveSourceDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.galleryService.rebindDriveSource(id, dto, user, req);
  }

  @Patch('collections/:id')
  @Can('gallery.manage')
  updateCollection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGalleryCollectionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.galleryService.updateCollection(id, dto, user, req);
  }

  @Delete('collections/:id')
  @Can('gallery.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeCollection(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.galleryService.removeCollection(id, user, req);
  }

  @Post()
  @Can('gallery.manage')
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateGalleryItemDto,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.galleryService.create(dto, file, user, req);
  }

  @Patch(':id')
  @Can('gallery.manage')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGalleryItemDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.galleryService.update(id, dto, user, req);
  }

  @Delete(':id')
  @Can('gallery.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.galleryService.remove(id, user, req);
  }
}
