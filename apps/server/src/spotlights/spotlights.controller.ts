import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  Param,
  Req,
  HttpCode,
  HttpStatus,
  ParseEnumPipe,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request } from 'express';
import { SpotlightType } from '@prisma/client';
import { SpotlightsService } from './spotlights.service';
import { UpsertSpotlightDto } from './dto/upsert-spotlight.dto';
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { imageUploadOptions } from '../storage/image-upload.options';
import type { AuthUser } from '../auth/interfaces/auth-user.interface';

@Controller('spotlights')
export class SpotlightsController {
  constructor(private readonly spotlightsService: SpotlightsService) {}

  // PUBLIC: homepage patron / personality-of-the-week sections
  @Public()
  @Get('published')
  getPublished() {
    return this.spotlightsService.getPublished();
  }

  // Management surface — includes unpublished rows
  @Get()
  @Can('spotlights.manage')
  findAll() {
    return this.spotlightsService.findAll();
  }

  @Put(':type')
  @Can('spotlights.manage')
  @HttpCode(HttpStatus.OK)
  upsert(
    @Param('type', new ParseEnumPipe(SpotlightType)) type: SpotlightType,
    @Body() dto: UpsertSpotlightDto,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    return this.spotlightsService.upsert(type, dto, user, req);
  }

  @Post(':type/photo')
  @Can('spotlights.manage')
  @UseInterceptors(FileInterceptor('image', imageUploadOptions))
  setPhoto(
    @Param('type', new ParseEnumPipe(SpotlightType)) type: SpotlightType,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
    @Req() req: Request,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.spotlightsService.setPhoto(type, file, user, req);
  }
}
