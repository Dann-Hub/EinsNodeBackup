import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Request,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserRole } from '@prisma/client';

import { SettingsService } from './settings.service';
import { StorageService } from '../storage/storage.service';
import { imageUploadOptions } from '../storage/image-upload.options';
import { BRANDING_FIELDS, BODY_FONTS, DISPLAY_FONTS } from './branding';
import { Public } from '../auth/public.decorator';
import { Roles } from '../auth/roles.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthRequest } from '../users/users.controller';

// Deliberately a separate controller from SettingsController, which is
// @Roles(ADMIN) at class level: the GET here has to stay anonymous because the
// public site, the login page and receipt verification all render before
// anyone authenticates.
@Controller('branding')
export class BrandingController {
  constructor(
    private readonly settingsService: SettingsService,
    private readonly storageService: StorageService,
  ) {}

  // PUBLIC: every page needs the name, logo, palette and fonts to render.
  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  async get() {
    return this.settingsService.getBranding();
  }

  // The field catalog drives the admin form (labels, grouping, input type).
  // Admin-only — it is configuration metadata, not public content.
  @Get('fields')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  fields() {
    return {
      fields: BRANDING_FIELDS,
      fonts: { display: [...DISPLAY_FONTS], body: [...BODY_FONTS] },
    };
  }

  @Put()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @HttpCode(HttpStatus.OK)
  async update(
    @Body() body: { values?: Record<string, string> },
    @Request() req: AuthRequest,
  ) {
    if (!body?.values || typeof body.values !== 'object') {
      throw new BadRequestException('Expected a "values" object');
    }
    return this.settingsService.updateBranding(body.values, req.user);
  }

  // Logo/favicon/share-image upload. Goes straight to GCS like every other
  // image in this app — Cloud Run's filesystem is ephemeral.
  @Post('image')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  async uploadImage(
    @UploadedFile() file: Express.Multer.File,
    @Body('key') key: string,
    @Request() req: AuthRequest,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');

    const allowed = ['brand.logoUrl', 'brand.faviconUrl', 'brand.ogImageUrl'];
    if (!allowed.includes(key)) {
      throw new BadRequestException(
        `key must be one of: ${allowed.join(', ')}`,
      );
    }

    const url = await this.storageService.uploadFile(file, 'branding');
    await this.settingsService.updateBranding({ [key]: url }, req.user);

    return { key, url };
  }
}
