import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
  ParseUUIDPipe,
  Request, // <-- 1. Imported Request
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { imageUploadOptions } from '../storage/image-upload.options';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { Can } from '../auth/can.decorator';
import { Public } from '../auth/public.decorator';
import type { AuthRequest } from '../users/users.controller'; // <-- 2. Imported AuthRequest type

@Controller('events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  @Can('events.manage')
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() dto: CreateEventDto,
    @Request() req: AuthRequest, // <-- 3. Extracted req
  ) {
    const event = await this.eventsService.create(dto, req.user);

    return event;
  }

  // PUBLIC: event listings are shown on the marketing homepage
  @Public()
  @Get()
  @HttpCode(HttpStatus.OK)
  findAll() {
    return this.eventsService.findAll();
  }

  @Public()
  @Get('upcoming')
  @HttpCode(HttpStatus.OK)
  getUpcoming() {
    return this.eventsService.getUpcoming();
  }

  @Public()
  @Get('past')
  @HttpCode(HttpStatus.OK)
  getPast() {
    return this.eventsService.getPast();
  }

  @Get('stats')
  @Can('events.manage')
  @HttpCode(HttpStatus.OK)
  getStats() {
    return this.eventsService.getStats();
  }

  // PUBLIC: slim counts for the /events page hero ("N this year / M upcoming").
  @Public()
  @Get('stats/public')
  @HttpCode(HttpStatus.OK)
  getPublicStats() {
    return this.eventsService.getPublicStats();
  }

  @Public()
  @Get(':id')
  @HttpCode(HttpStatus.OK)
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.eventsService.findOne(id);
  }

  @Patch(':id')
  @Can('events.manage')
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEventDto,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    const updated = await this.eventsService.update(id, dto, req.user);

    return updated;
  }

  @Post(':id/thumbnail')
  @Can('events.manage')
  @UseInterceptors(FileInterceptor('thumbnail', imageUploadOptions))
  @HttpCode(HttpStatus.OK)
  async uploadThumbnail(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File,
    @Request() req: AuthRequest,
  ) {
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }

    const updated = await this.eventsService.uploadThumbnail(
      id,
      file,
      req.user,
    );

    return updated;
  }

  @Delete(':id')
  @Can('events.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req: AuthRequest, // <-- Extracted req
  ) {
    const removed = await this.eventsService.remove(id, req.user);

    return removed;
  }
}
