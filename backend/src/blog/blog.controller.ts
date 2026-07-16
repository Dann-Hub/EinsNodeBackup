import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { BlogService } from './blog.service';
import { CreateBlogPostDto } from './dto/create-blog-post.dto';
import { UpdateBlogPostDto } from './dto/update-blog-post.dto';
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';
import { mediaUploadOptions } from '../storage/media-upload.options';

@Controller('blog')
export class BlogController {
  constructor(private readonly blogService: BlogService) {}

  @Post()
  @Can('blog.manage')
  @HttpCode(HttpStatus.CREATED)
  create(
    @Body() dto: CreateBlogPostDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.blogService.create(dto, user, req);
  }

  // Uploads a piece of inline editor media (image/video/audio/PDF) straight to
  // GCS and returns its public URL for the rich-text editor to embed.
  @Post('media')
  @Can('blog.manage')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('file', mediaUploadOptions))
  async uploadMedia(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.blogService.uploadMedia(file);
  }

  // Uploads a cover photo: original to GCS plus a 640px AVIF thumbnail for
  // listing cards. Returns { url, thumbnailUrl }.
  @Post('cover')
  @Can('blog.manage')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(FileInterceptor('file', mediaUploadOptions))
  async uploadCover(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException('The cover must be an image');
    }
    return this.blogService.uploadCover(file);
  }

  // Includes drafts — admin/management surface
  @Get()
  @Can('blog.manage')
  findAll() {
    return this.blogService.findAll();
  }

  // PUBLIC: the /blog listing — published only, newest first
  @Public()
  @Get('published')
  getPublished() {
    return this.blogService.getPublished();
  }

  // PUBLIC: a single published post by slug
  @Public()
  @Get('published/:slug')
  getBySlug(@Param('slug') slug: string) {
    return this.blogService.getBySlug(slug);
  }

  @Get(':id')
  @Can('blog.manage')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.blogService.findOne(id);
  }

  @Patch(':id')
  @Can('blog.manage')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBlogPostDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.blogService.update(id, dto, user, req);
  }

  @Delete(':id')
  @Can('blog.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.blogService.remove(id, user, req);
  }
}
