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
  ParseUUIDPipe,
  UseInterceptors,
  UploadedFile,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { GalleryService } from './gallery.service';
import { CreateGalleryItemDto } from './dto/create-gallery-item.dto';
import { UpdateGalleryItemDto } from './dto/update-gallery-item.dto';
import { CreateGalleryCollectionDto } from './dto/create-gallery-collection.dto';
import { UpdateGalleryCollectionDto } from './dto/update-gallery-collection.dto';
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { imageUploadOptions } from '../storage/image-upload.options';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

@Controller('gallery')
export class GalleryController {
  constructor(private readonly galleryService: GalleryService) {}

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

  // Whether Google accounts are connected for Drive access (the connect
  // flow itself lives at /auth/google and is admin-only). Owner-scoped:
  // callers only see the accounts they connected themselves.
  @Get('drive/status')
  @Can('gallery.manage')
  getDriveStatus(@CurrentUser() user: AuthUser) {
    return this.galleryService.getDriveStatus(user.id);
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

  @Post('collections')
  @Can('gallery.manage')
  @HttpCode(HttpStatus.CREATED)
  createCollection(
    @Body() dto: CreateGalleryCollectionDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.galleryService.createCollection(dto, user, req);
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
