import {
  Controller,
  Get,
  Post,
  Delete,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Request,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';
import { HomeService } from './home.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Public } from '../auth/public.decorator';
import { imageUploadOptions } from '../storage/image-upload.options';
import type { AuthRequest } from '../users/users.controller';

@Controller('home')
export class HomeController {
  constructor(private readonly homeService: HomeService) {}

  // PUBLIC: registered member count, chapter count, founding year for the homepage stats strip
  @Public()
  @Get('stats')
  @HttpCode(HttpStatus.OK)
  getStats() {
    return this.homeService.getStats();
  }

  // PUBLIC: the currently active homepage hero photo, if one has been set
  @Public()
  @Get('hero-image')
  @HttpCode(HttpStatus.OK)
  getHeroImage() {
    return this.homeService.getHeroImage();
  }

  // ADMIN ONLY: replace the homepage hero photo
  @Post('hero-image')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async uploadHeroImage(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthRequest,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    const result = await this.homeService.setHeroImage(file, req.user);

    return result;
  }

  // PUBLIC: every hero carousel photo, legacy single image included
  @Public()
  @Get('hero-images')
  @HttpCode(HttpStatus.OK)
  getHeroImages() {
    return this.homeService.getHeroImages();
  }

  // ADMIN ONLY: append a photo to the hero carousel
  @Post('hero-images')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async addHeroImage(
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthRequest,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    return this.homeService.addHeroImage(file, req.user);
  }

  // ADMIN ONLY: remove a photo from the hero carousel by its URL
  @Delete('hero-images')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  removeHeroImage(@Query('url') url: string, @Request() req: AuthRequest) {
    if (!url) {
      throw new BadRequestException('Query parameter "url" is required');
    }

    return this.homeService.removeHeroImage(url, req.user);
  }
}
